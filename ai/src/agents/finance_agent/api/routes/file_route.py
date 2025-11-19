from fastapi import APIRouter, File, UploadFile, HTTPException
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

class StartSessionResponse(BaseModel):
    session_id: str
    file_id: str
    message: str = "Session started – agent ready!"

router = APIRouter(prefix="/file", tags=["File"])
@router.post("/upload", response_model=FileUploadResponse)
async def upload_file(file: UploadFile = File(...)):
    if not file.filename:
        raise HTTPException(400, "No file selected")

    suffix = Path(file.filename).suffix or ".bin"
    temp_path = Path(tempfile.gettempdir()) / f"{uuid4()}{suffix}"
    temp_path.write_bytes(await file.read())

    try:
        result = file_service.upload_to_storage(
            file_path=str(temp_path),
            object_name=f"{uuid4()}_{file.filename}",
            presign=True,
            expires=7 * 24 * 3600
        )
        return FileUploadResponse(
            file_id=result["file_id"],
            filename=file.filename,
            message="File uploaded successfully"
        )
    finally:
        temp_path.unlink(missing_ok=True)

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

@router.post("/process", response_model=ProcessFileResponse)
async def process_file(request: ProcessFileRequest):
    local_path = get_local_path(request.file_id)

    try:
        result = file_service.process_financial_file(
            file_path=local_path,
            sheet_name=request.sheet_name
        )
        payload = json.loads(result) if isinstance(result, str) else result

        return ProcessFileResponse(**payload)
    finally:
        cleanup_temp_file(local_path)