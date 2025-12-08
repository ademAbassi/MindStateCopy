from fastapi import APIRouter, File, Form, UploadFile, HTTPException, Depends
from uuid import uuid4
from pathlib import Path
import tempfile
import json
from pydantic import BaseModel
from typing import Any, Optional, Dict, List
from sqlalchemy.orm import Session
from sqlalchemy import text

from ai.src.agents.finance_agent.services.file_service import file_service
from ai.src.agents.finance_agent.api.schemas.file_schema import (
    FileUploadResponse, ProcessFileRequest, ProcessFileResponse
)
from ai.src.agents.finance_agent.utils.logger import log
from ai.src.data.db import get_db
from ...services.agent_r import FinanceBotAgent

router = APIRouter(prefix="/file", tags=["File"])

# -----------------------------
# Response Models
# -----------------------------
class StartSessionResponse(BaseModel):
    session_id: str
    file_id: str
    message: str = "Session started – agent ready!"

class AskResponse(BaseModel):
    session_id: str
    result: str
    task: str
    kpis: Optional[Dict[str, Any]] = None
    pdf_url: Optional[str] = None

class Message(BaseModel):
    role: str
    content: str
    task: Optional[str] = None
    kpis: Optional[Dict[str, Any]] = None
    pdf_url: Optional[str] = None

class HistoryResponse(BaseModel):
    session_id: str
    messages: List[Message]

# -----------------------------
# Initialize Session / Upload
# -----------------------------
@router.post("/initialize", response_model=StartSessionResponse)
async def upload_and_start_session(
    file: UploadFile = File(...),
    sheet_name: str = Form("Sheet1"),
    db: Session = Depends(get_db)
):
    if not file.filename:
        raise HTTPException(400, "No file selected")

    file_bytes = await file.read()
    suffix = Path(file.filename).suffix or ".xlsx"
    temp_path = Path(tempfile.gettempdir()) / f"{uuid4()}{suffix}"
    temp_path.write_bytes(file_bytes)

    try:
        # 1️⃣ Process file to extract JSON metadata
        processed_json = file_service.process_financial_file(
            file_path=str(temp_path),
            sheet_name=sheet_name
        )

        # 2️⃣ Save file + metadata in DB
        db_file_id = file_service.save_file_db(
            db=db,
            file_bytes=file_bytes,
            filename=file.filename,
            processed_json=processed_json,
            sheet_name=sheet_name
        )
        log.info(f"File saved to DB with ID: {db_file_id}")

        # 3️⃣ Upload to MinIO
        upload_result = file_service.upload_to_storage(
            file_path=str(temp_path),
            object_name=f"{uuid4()}_{file.filename}",
            presign=True,
            expires=7 * 24 * 3600
        )
        file_id = upload_result["file_id"]
        log.info(f"File uploaded to MinIO: {file_id}")

        # 4️⃣ Create session & initialize agent
        session_id = str(uuid4())
        agent = FinanceBotAgent(file_id=file_id, session_id=session_id)
        agent.load_context(session_id=session_id, sheet_name=sheet_name)
        file_service.active_sessions[session_id] = agent

        log.info(f"Session initialized successfully: {session_id}")

        return StartSessionResponse(
            session_id=session_id,
            file_id=file_id,
            message="File uploaded & agent ready with loaded financial data!"
        )

    except Exception as e:
        log.error(f"Initialize failed: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        temp_path.unlink(missing_ok=True)

# -----------------------------
# Ask Question
# -----------------------------
@router.post("/ask", response_model=AskResponse)
def ask_question(
    session_id: str = Form(...),
    user_query: str = Form(...),
    sheet_name: str = Form("Sheet1")
):
    if session_id not in file_service.active_sessions:
        raise HTTPException(status_code=404, detail="Session not found. Please upload a file first.")

    agent = file_service.active_sessions[session_id]

    # Normalize agent state / context
    for attr in ["state", "context", "input_data", "financial_data", "payload"]:
        if hasattr(agent, attr):
            val = getattr(agent, attr)
            if isinstance(val, str):
                try:
                    setattr(agent, attr, json.loads(val))
                except Exception as e:
                    log.error(f"Failed to parse {attr} JSON: {e}")

    try:
        agent_response = agent.run(user_query=user_query, sheet_name=sheet_name)
        if "error" in agent_response:
            raise HTTPException(status_code=500, detail=agent_response.get("error", "Unknown error"))

        task = agent_response.get("task", "chat")
        result_data = agent_response.get("result", {})

        # Normalize response
        result = ""
        kpis = None
        pdf_url = None

        if task == "analyse_transactions":
            kpis = result_data.get("kpis_json")
            result = result_data.get("summary", "KPIs analyzed successfully.")
        elif task == "generate_daily_report":
            pdf_url = result_data.get("pdf_url")
            result = f"PDF report generated successfully at {pdf_url}."
        elif task == "summarize_kpis":
            result = result_data.get("response", "KPIs summarized.")
        else:
            result = result_data.get("response", "Response generated.")

        return AskResponse(
            session_id=session_id,
            result=result,
            task=task,
            kpis=kpis,
            pdf_url=pdf_url
        )

    except Exception as e:
        log.error(f"Ask failed: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# -----------------------------
# Get Session History
# -----------------------------
@router.get("/history/{session_id}", response_model=HistoryResponse)
def get_finance_bot_history(session_id: str, db: Session = Depends(get_db)):
    try:
        sql = text("SELECT message FROM financebot_history WHERE session_id = :sid ORDER BY id ASC")
        rows = db.execute(sql, {"sid": session_id}).fetchall()

        if not rows:
            raise HTTPException(404, "No history found for this session.")

        messages = []
        for (raw_json,) in rows:
            try:
                msg = json.loads(raw_json)
            except Exception:
                continue

            msg_type = msg.get("type", "human")
            data = msg.get("data", {})
            content = data.get("content", "")
            additional = data.get("additional_kwargs", {}) or {}

            # Normalize content
            if isinstance(content, list):
                content = " ".join([b.get("text", "") for b in content if isinstance(b, dict)])
            elif isinstance(content, dict):
                content = content.get("text", str(content))

            role = "user" if "human" in msg_type.lower() else "assistant"

            mapped = {
                "role": role,
                "content": str(content),
                "task": None,
                "kpis": None,
                "pdf_url": None
            }

            # Enrich assistant responses
            if role == "assistant":
                result_blob = additional.get("result") or additional
                if isinstance(result_blob, dict):
                    task = result_blob.get("task")
                    result = result_blob.get("result", {})
                    mapped["task"] = task
                    mapped["content"] = result.get("summary") or result.get("response") or mapped["content"]
                    if task == "analyse_transactions":
                        mapped["kpis"] = result.get("kpis_json")
                    if task == "generate_daily_report":
                        mapped["pdf_url"] = result.get("pdf_url")

            messages.append(Message(**mapped))

        return HistoryResponse(session_id=session_id, messages=messages)

    except Exception as e:
        log.error(f"History error: {e}")
        raise HTTPException(500, f"Failed to fetch history: {str(e)}")
