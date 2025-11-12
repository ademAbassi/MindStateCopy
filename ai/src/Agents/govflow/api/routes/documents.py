from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File
from sqlalchemy.orm import Session
from io import BytesIO
from ai.src.Agents.govflow.db.db_utils import save_raw_document
from ai.src.Agents.govflow.services.agent import analyze_document
from ai.src.Agents.govflow.db import get_db

router = APIRouter(prefix="/api/documents", tags=["Documents"])

@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_document(file: UploadFile = File(...), db: Session = Depends(get_db)):
    """Upload and analyze document"""
    try:
        # Save the uploaded file
        file_path = f"uploads/{file.filename}"
        with open(file_path, "wb") as f:
            f.write(await file.read())

        # Analyze the document (this is the extraction + AI processing part)
        document_id = analyze_document(file_path)

        return {"document_id": document_id, "message": "Document uploaded and analysis started."}
    
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to process document: {str(e)}"
        )

