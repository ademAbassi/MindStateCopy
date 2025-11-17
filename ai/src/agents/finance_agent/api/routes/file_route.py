import json
from src.agents.finance_agent.services import file_service
from src.agents.finance_agent.api.schemas.file_schema import FileUploadResponse ,FileProcessRequest, FileProcessResponse
from fastapi import APIRouter, Depends, HTTPException, status, File, UploadFile, Query


router = APIRouter(prefix="/api/file", tags=["File"])

@router.post("/upload", response_model=FileUploadResponse)
async def upload_file(file: UploadFile = File(...)):
    try:
        import tempfile
        with tempfile.NamedTemporaryFile(delete=False, suffix=file.filename) as tmp:
            content = await file.read()
            tmp.write(file.read())
            tmp_path = tmp.name

        result = await file_service.upload_to_storage(
            file_path=tmp_path,
            object_name=file.filename
        )
        return FileUploadResponse(**result)
    except Exception as e:
        raise HTTPException(500, f"Upload failed: {str(e)}")
    finally:
        import os
        if 'tmp_path' in locals() and os.path.exists(tmp_path):
            os.unlink(tmp_path)


@router.post("/process", response_model=FileProcessResponse)
def process_file(request: FileProcessRequest):
    try:
        payload = file_service.process_financial_file(
            file_path=request.file_url,
            sheet_name=request.sheet_name
        )
        return FileProcessResponse(**json.loads(payload))
    except Exception as e:
        raise HTTPException(400, f"Processing failed: {str(e)}")