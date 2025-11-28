from fastapi import APIRouter, File, Form, UploadFile, HTTPException ,Depends
from uuid import uuid4
from pathlib import Path
import tempfile
import json
from pydantic import BaseModel
from ai.src.agents.finance_agent.services.file_service import file_service
from ai.src.agents.finance_agent.api.schemas.file_schema import (
    FileUploadResponse, ProcessFileRequest, ProcessFileResponse
)
from .utils import get_local_path, cleanup_temp_file
from ai.src.agents.finance_agent.utils.logger import log
from typing import Any, Optional, Dict ,List
from sqlalchemy.orm import Session
from ai.src.data.db import get_db
from sqlalchemy import text

class StartSessionResponse(BaseModel):
    session_id: str
    file_id: str
    message: str = "Session started – agent ready!"


class AskResponse(BaseModel):
    session_id: str
    result: str
    task: str
 

router = APIRouter(prefix="/file", tags=["File"])

@router.post("/initialize", response_model=StartSessionResponse)
async def upload_and_start_session(
    file: UploadFile = File(...),
    sheet_name: str = Form("Sheet1"),
    db: Session = Depends(get_db)
):
    if not file.filename:
        raise HTTPException(400, "No file selected")
    
    # Read file bytes once
    file_bytes = await file.read()
    
    suffix = Path(file.filename).suffix or ".xlsx"
    temp_path = Path(tempfile.gettempdir()) / f"{uuid4()}{suffix}"
    temp_path.write_bytes(file_bytes)

    db_file_id = None
    minio_file_id = None

    try:
        # 1. Process file to get JSON metadata
        processed_json = file_service.process_financial_file(
            file_path=str(temp_path),
            sheet_name=sheet_name
        )

        # 2. SAVE TO POSTGRES (doesn't lock files)
        db_file_id = file_service.save_file_db(
            db=db,
            file_bytes=file_bytes,
            filename=file.filename,
            processed_json=processed_json,
            sheet_name=sheet_name
        )
        log.info(f"✅ File saved to DB with ID: {db_file_id}")

        # 3. Upload to MinIO with FORCE CLOSE
        upload_result = file_service.upload_to_storage(
            file_path=str(temp_path),
            object_name=f"{uuid4()}_{file.filename}",
            presign=True,
            expires=7 * 24 * 3600
        )
        minio_file_id = upload_result["file_id"]
        log.info(f"✅ File uploaded to MinIO: {minio_file_id}")

        # 4. Generate session_id
        session_id = str(uuid4())

        # 5. Initialize agent
        agent = file_service.initialize_agent(
            file_id=minio_file_id,
            session_id=session_id
        )
        agent.db_file_id = db_file_id  # Store DB reference
        
        file_service.active_sessions[session_id] = agent

        log.info(f"✅ Session started: {session_id}")

        return StartSessionResponse(
            session_id=session_id,
            file_id=minio_file_id,
            message=f"✅ File uploaded to MinIO+DB (DB ID: {db_file_id}) & agent initialized!"
        )

    except Exception as e:
        log.error(f"❌ Initialize failed: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Initialization failed: {str(e)}")
    
    finally:
        try:
            if temp_path.exists():
                # Method 1: Try normal delete
                temp_path.unlink(missing_ok=True)
                log.debug(f"✅ Temp file deleted: {temp_path}")
        except PermissionError as pe:
            log.warning(f"⚠️  Could not delete temp file (locked): {temp_path}")
            log.warning(f"   Error: {pe}")
            # Method 2: Force delete after delay 
            import time
            try:
                time.sleep(1)  
                temp_path.unlink(missing_ok=True)
                log.debug(f"✅ Temp file force-deleted: {temp_path}")
            except:
                log.warning(f"⚠️  Temp file still locked, ignoring: {temp_path}")
        except Exception as cleanup_error:
            log.warning(f"⚠️  Cleanup error (non-critical): {cleanup_error}")

@router.post("/ask", response_model=AskResponse)
def ask_question(
    session_id: str = Form(...),
    user_query: str = Form(...),
    sheet_name: str = Form("Sheet1")
):
    """
    Ask the agent a question in an ongoing session .
    """
    try:
        if session_id not in file_service.active_sessions:
            raise HTTPException(
                status_code=404,
                detail="Session not found."
            )

        agent = file_service.active_sessions[session_id]

        agent_response = agent.run(user_query, sheet_name=sheet_name)  

        if "error" in agent_response:
            raise HTTPException(status_code=500, detail=agent_response.get("error", "Unknown error"))

        task = agent_response["task"]
        result_data = agent_response["result"]
        result = ""

        # Parse based on task 
        if task == "analyse_transactions":
            kpis = result_data.get("kpis_json")
            result = result_data.get("summary", "KPIs analyzed successfully.")

        elif task == "generate_daily_report":
            pdf_url = result_data.get("pdf_url")
            result = f"PDF report generated successfully at {pdf_url}."

        elif task == "summarize_kpis":
            result = result_data.get("response", "KPIs summarized.")

        else:  # Fallback for chat or other tasks
            result = result_data.get("response", "Response generated.")

        return AskResponse(
            session_id=session_id,
            result=result,
            task=task
        )

    except HTTPException:
        raise
    except Exception as e:
        log.error(f"Ask failed: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


class Message(BaseModel):
    role: str
    content: str
    task: Optional[str] = None
 

class HistoryResponse(BaseModel):
    session_id: str
    messages: List[Message]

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
            except:
                continue

            msg_type = msg.get("type", "human")
            data = msg.get("data", {})
            content = data.get("content", "")
            additional = data.get("additional_kwargs", {}) or {}

            # Normalize content (string or list of blocks)
            if isinstance(content, list):
                content = " ".join([b.get("text", "") for b in content if isinstance(b, dict)])
            elif isinstance(content, dict):
                content = content.get("text", str(content))

            role = "user" if "human" in msg_type.lower() else "assistant"

            mapped = {
                "role": role,
                "content": str(content),
                "task": additional.get("task")
            }

            # Finance enrichment for assistant messages
            if role == "assistant" and "result" in additional:
                result = additional.get("result") or additional
                if isinstance(result, dict):
                    if mapped["task"] == "analyse_transactions":
                       mapped["kpis"] = result.get("kpis_json")
                       mapped["content"] = result.get("summary", mapped["content"])
                    elif mapped["task"] == "generate_daily_report":
                        mapped["pdf_url"] = result.get("pdf_url")
                    elif mapped["task"] == "summarize_kpis":
                        mapped["content"] = result.get("response", mapped["content"])
    
            messages.append(Message(**mapped))

        return HistoryResponse(session_id=session_id, messages=messages)

    except Exception as e:
        log.error(f"History error: {e}")
        raise HTTPException(500, f"Failed to fetch history: {str(e)}")