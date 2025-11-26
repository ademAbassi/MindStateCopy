from fastapi import APIRouter, File, Form, UploadFile, HTTPException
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
from typing import Any, Optional, Dict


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

router = APIRouter(prefix="/file", tags=["File"])

@router.post("/initialize", response_model=StartSessionResponse)
async def upload_and_start_session(file: UploadFile = File(...)):
    if not file.filename:
        raise HTTPException(400, "No file selected")

    suffix = Path(file.filename).suffix or ".xlsx"
    temp_path = Path(tempfile.gettempdir()) / f"{uuid4()}{suffix}"
    temp_path.write_bytes(await file.read())

    try:
        # 1. Upload dans MinIO
        upload_result = file_service.upload_to_storage(
            file_path=str(temp_path),
            object_name=f"{uuid4()}_{file.filename}",
            presign=True,
            expires=7 * 24 * 3600
        )
        file_id = upload_result["file_id"]

        # 2. Génère une session_id
        session_id = str(uuid4())

        # 3. Initialise l'agent avec le fichier
        agent=file_service.initialize_agent(
            file_id=file_id,
            session_id=session_id
        )
        log.info(f"Session started: {session_id} | File: {file.filename}")

        return StartSessionResponse(
            session_id=session_id,
            file_id=file_id,
            message="File uploaded & agent initialized – you can chat now!"
        )

    finally:
        temp_path.unlink(missing_ok=True)

@router.post("/ask", response_model=AskResponse)
def ask_question(
    session_id: str = Form(...),
    user_query: str = Form(...),
    sheet_name: str = Form("Sheet1")
):
    """
    Ask the agent a question in an ongoing session (multi-turn conversation).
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
        kpis = None
        pdf_url = None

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
            task=task,
            kpis=kpis,
            pdf_url=pdf_url
        )

    except HTTPException:
        raise
    except Exception as e:
        log.error(f"Ask failed: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

