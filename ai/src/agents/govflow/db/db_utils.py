from datetime import datetime, timezone
import json
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.agents.govflow.db.models import Document, DocumentAnalysis

from sqlalchemy import desc

from ai.src.agents.govflow.db.models import GovFlowChatHistory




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
        db.refresh(analysis) 

        print(f"Analyse sauvegardée pour le document {document_id}")
        return analysis  # retourner l'objet analysis
        
        
        
def get_document(document_id: int):
    """Retrieve a raw document by ID."""
    with next(get_db()) as db:
        return db.get(Document, document_id)


def get_analysis(document_id: int):
    """Retrieve the analysis row linked to a document."""
    with next(get_db()) as db:
        return (
            db.query(DocumentAnalysis)
            .filter(DocumentAnalysis.document_id == document_id)
            .first()
        )

def get_all_documents():
    """Retrieve all stored documents."""
    with next(get_db()) as db:
        docs = db.query(Document).all()
        return docs
    
    
# ===================================================================
# 2. Gestion de l’historique conversationnel GovFlow
# ===================================================================

def save_chat_message(session_id: str, message_type: str, content: str):
    """
    Sauvegarde manuelle d’un message (utile si tu n’utilises pas SQLChatMessageHistory directement)
    """
    with next(get_db()) as db:
        chat_msg = GovFlowChatHistory(
            session_id=session_id,
            type=message_type,  # "human" ou "ai"
            message=json.dumps({"data": {"content": content}}, ensure_ascii=False),
            created_at=datetime.now(timezone.utc),
        )
        db.add(chat_msg)
        db.commit()


def get_chat_history(session_id: str, limit: int = 50):
    """
    Récupère l’historique complet d’une session (ordonné par date)
    """
    with next(get_db()) as db:
        results = (
            db.query(GovFlowChatHistory)
            .filter(GovFlowChatHistory.session_id == session_id)
            .order_by(GovFlowChatHistory.created_at.asc())
            .limit(limit)
            .all()
        )
        return results


def clear_chat_history(session_id: str):
    """Supprime tout l’historique d’une session"""
    with next(get_db()) as db:
        db.query(GovFlowChatHistory).filter(GovFlowChatHistory.session_id == session_id).delete()
        db.commit()
        print(f"[DB] Historique effacé pour la session {session_id}")


def get_last_user_message(session_id: str):
    """Récupère le dernier message humain d’une session"""
    with next(get_db()) as db:
        msg = (
            db.query(GovFlowChatHistory)
            .filter(
                GovFlowChatHistory.session_id == session_id,
                GovFlowChatHistory.type == "human"
            )
            .order_by(desc(GovFlowChatHistory.created_at))
            .first()
        )
        return json.loads(msg.message)["data"]["content"] if msg else None
