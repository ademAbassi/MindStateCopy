# ai/src/agents/insight_agent/services/conversation_service.py
from typing import Optional, Tuple, List

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..db.models import InsightConversation
from ..utils.logger import log


def create_conversation(user_id: str, title: str, db: Session) -> InsightConversation:
    """Create a new insight conversation"""
    log.info(f"[CONVERSATION_SERVICE] Creating conversation - user_id: {user_id}")
    
    conversation = InsightConversation(
        user_id=user_id,
        title=title[:50] if title else None
    )
    
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    
    log.info(f"[CONVERSATION_SERVICE] Conversation created - id: {conversation.id}")
    return conversation


def get_conversation(conversation_id: str, user_id: str, db: Session) -> InsightConversation:
    """Get a conversation by ID, verifying ownership"""
    log.debug(f"[CONVERSATION_SERVICE] Getting conversation - id: {conversation_id}")
    
    conversation = db.query(InsightConversation).filter(
        InsightConversation.id == conversation_id,
        InsightConversation.user_id == user_id
    ).first()
    
    if not conversation:
        log.warning(f"[CONVERSATION_SERVICE] Conversation not found - id: {conversation_id}")
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    return conversation


def list_conversations(
    user_id: str, 
    db: Session, 
    limit: int = 50, 
    offset: int = 0
) -> Tuple[List[InsightConversation], int]:
    """List conversations for a user with pagination"""
    log.debug(f"[CONVERSATION_SERVICE] Listing conversations - user_id: {user_id}")
    
    query = db.query(InsightConversation).filter(InsightConversation.user_id == user_id)
    total = query.count()
    
    conversations = query.order_by(
        InsightConversation.updated_at.desc()
    ).offset(offset).limit(limit).all()
    
    log.info(f"[CONVERSATION_SERVICE] Found {len(conversations)} conversations")
    return conversations, total


def delete_conversation(conversation_id: str, user_id: str, db: Session) -> None:
    """Delete a conversation"""
    log.info(f"[CONVERSATION_SERVICE] Deleting conversation - id: {conversation_id}")
    
    conversation = get_conversation(conversation_id, user_id, db)
    
    db.delete(conversation)
    db.commit()
    
    log.info(f"[CONVERSATION_SERVICE] Conversation deleted - id: {conversation_id}")


def save_report(conversation_id: str, html_content: str, db: Session) -> None:
    """Save report HTML to conversation"""
    log.info(f"[CONVERSATION_SERVICE] Saving report - conversation_id: {conversation_id}")
    
    conversation = db.query(InsightConversation).filter(
        InsightConversation.id == conversation_id
    ).first()
    
    if conversation:
        conversation.latest_report_html = html_content
        db.commit()
        log.info(f"[CONVERSATION_SERVICE] Report saved - conversation_id: {conversation_id}")
    else:
        log.warning(f"[CONVERSATION_SERVICE] Conversation not found for report - id: {conversation_id}")


def get_report(conversation_id: str, db: Session) -> Optional[str]:
    """Get report HTML from conversation"""
    conversation = db.query(InsightConversation).filter(
        InsightConversation.id == conversation_id
    ).first()
    
    if conversation:
        return conversation.latest_report_html
    return None
