from datetime import datetime, timezone
from govflow.db import SessionLocal
from govflow.db.models import Document, DocumentAnalysis

def save_raw_document(file_path, raw_text):
    session = SessionLocal()
    doc = Document(
        file_path=file_path,
        raw_text=raw_text,
        status="extracted",
        created_at=datetime.now(timezone.utc)
    )
    session.add(doc)
    session.commit()
    session.refresh(doc)
    session.close()
    return doc.id

def save_analysis(document_id, analysis_data):
    session = SessionLocal()
    analysis = DocumentAnalysis(
        document_id=document_id,
        type_document=analysis_data.get("type_document"),
        auteur=analysis_data.get("auteur"),
        date=analysis_data.get("date"),
        informations_cles=str(analysis_data.get("informations_cles")),
        resume=analysis_data.get("resume"),
        service_concerne=analysis_data.get("service_concerne")
    )
    session.add(analysis)

    doc = session.query(Document).get(document_id)
    if doc:
        doc.status = "analyzed"

    session.commit()
    session.close()
