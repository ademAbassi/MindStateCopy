from fastapi import APIRouter, File, UploadFile, HTTPException
from uuid import uuid4
from pathlib import Path
import tempfile
import json

from ai.src.agents.finance_agent.services.file_service import file_service
from ai.src.agents.finance_agent.api.schemas.file_schema import (
    FileUploadResponse, ProcessFileRequest, ProcessFileResponse
)
from .utils import get_local_path, cleanup_temp_file
from ai.src.agents.finance_agent.utils.logger import log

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