from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from ai.src.Agents.govflow.db.db_utils import save_analysis
from ai.src.Agents.govflow.db import get_db

router = APIRouter(prefix="/api/analysis", tags=["Analysis"])

@router.get("/{document_id}")
async def get_analysis(document_id: int, db: Session = Depends(get_db)):
    """Fetch document analysis results by document ID"""
    try:
        # Fetch the analysis from the database
        analysis = db.query(DocumentAnalysis).filter(DocumentAnalysis.document_id == document_id).first()
        if not analysis:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Analysis not found.")
        return {"document_id": document_id, "analysis": analysis}
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch analysis: {str(e)}"
        )
