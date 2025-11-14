from datetime import datetime, timezone
import json
from sqlalchemy.orm import Session

from src.data.db import get_db
from src.agents.govflow.db.models import Document, DocumentAnalysis


def save_raw_document(file_path: str, raw_text: str):
    """Save raw document using shared DB session."""
    with next(get_db()) as db:  
        doc = Document(
            file_path=file_path,
            raw_text=raw_text,
            status="extracted",
            created_at=datetime.now(timezone.utc)
        )
        db.add(doc)
        db.commit()
        db.refresh(doc)
        return doc.id


def save_analysis(document_id: int, analysis_data: dict):
    """Save structured analysis."""
    with next(get_db()) as db:   
        analysis = DocumentAnalysis(
            document_id=document_id,
            type_document=analysis_data.get("type_document"),
            auteur=analysis_data.get("author"),
            date=analysis_data.get("date"),
            informations_cles=json.dumps(analysis_data.get("key_information")),
            resume=analysis_data.get("summary"),
            service_concerne=analysis_data.get("relevant_department"),
        )
        db.add(analysis)

        doc = db.get(Document, document_id)
        if doc:
            doc.status = "analyzed"

        db.commit()

        print(f"Analyse sauvegardée pour le document {document_id}")
