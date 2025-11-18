
import json
from ai.src.agents.finance_agent.services.file_service import FileService
from ai.src.agents.finance_agent.api.schemas.file_schema import FileUploadResponse ,FileProcessRequest
from fastapi import APIRouter, Depends, HTTPException, status, File, UploadFile, Query
import tempfile
import os
import tempfile
from uuid import uuid4


router = APIRouter(prefix="/api/file", tags=["File"])
file_service = FileService()

@router.post("/upload", response_model=FileUploadResponse)
def upload_api_file(file: UploadFile = File(...)):
    """
    Fonction SYNCHRONE mais qui fait un await à l'intérieur → autorisé par FastAPI
    """
    try:
        content = file.file.read()   
        if not content:
            raise HTTPException(400, "Fichier vide")
        
        # Use the original file extension for the temp file (avoids hardcoding .xlsx)
        ext = os.path.splitext(file.filename)[1] or ".xlsx"

        temp_path = os.path.join(tempfile.gettempdir(),  f"{uuid4()}{ext}")
        
        with open(temp_path, "wb") as f:
            f.write(content)  

        # 3. Upload MinIO 
        result = file_service.upload_to_storage(
            file_path=temp_path,
            object_name=file.filename ,
            bucket_name="mindstate" 
        )

        # 4. Nettoyage
        os.remove(temp_path)

        return FileUploadResponse(
            file_id=result["file_id"],
            filename=file.filename,
            message="File uploaded successfully"
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")
    