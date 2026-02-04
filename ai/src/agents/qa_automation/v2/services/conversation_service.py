# ai/src/agents/qa_automation/v2/services/conversation_service.py
import json

from typing import Optional, Tuple, List
from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..db.models import QAConversationV2
from ..utils.logger import log

from ai.src.platform_core.services.title_service import generate_conversation_title


def create_conversation(user_id: str, title: str, db: Session) -> QAConversationV2:
    """Create a new QA V2 conversation"""
    log.info(f"[CONVERSATION_SERVICE_V2] Creating conversation - user_id: {user_id}")
    
    conversation = QAConversationV2(
        user_id=user_id,
        title=generate_conversation_title(title) if title else None
    )
    
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    
    log.info(f"[CONVERSATION_SERVICE_V2] Conversation created - id: {conversation.id}")
    return conversation


def get_conversation(conversation_id: str, user_id: str, db: Session) -> QAConversationV2:
    """Get a conversation by ID, verifying ownership"""
    log.debug(f"[CONVERSATION_SERVICE_V2] Getting conversation - id: {conversation_id}")
    
    conversation = db.query(QAConversationV2).filter(
        QAConversationV2.id == conversation_id,
        QAConversationV2.user_id == user_id
    ).first()
    
    if not conversation:
        log.warning(f"[CONVERSATION_SERVICE_V2] Conversation not found - id: {conversation_id}")
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    return conversation


def list_conversations(
    user_id: str, 
    db: Session, 
    limit: int = 50, 
    offset: int = 0
) -> Tuple[List[QAConversationV2], int]:
    """List conversations for a user with pagination"""
    log.debug(f"[CONVERSATION_SERVICE_V2] Listing conversations - user_id: {user_id}")
    
    query = db.query(QAConversationV2).filter(QAConversationV2.user_id == user_id)
    total = query.count()
    
    conversations = query.order_by(
        QAConversationV2.updated_at.desc()
    ).offset(offset).limit(limit).all()
    
    log.info(f"[CONVERSATION_SERVICE_V2] Found {len(conversations)} conversations")
    return conversations, total


def delete_conversation(conversation_id: str, user_id: str, db: Session) -> None:
    """Delete a conversation"""
    log.info(f"[CONVERSATION_SERVICE_V2] Deleting conversation - id: {conversation_id}")
    
    conversation = get_conversation(conversation_id, user_id, db)
    
    db.delete(conversation)
    db.commit()
    
    log.info(f"[CONVERSATION_SERVICE_V2] Conversation deleted - id: {conversation_id}")


def update_conversation_state(
    conversation_id: str,
    db: Session,
    test_cases: Optional[list] = None,
    test_results: Optional[list] = None,
    target_url: Optional[str] = None
) -> QAConversationV2:
    """Update conversation state (persists test_cases, test_results)"""
    log.debug(f"[CONVERSATION_SERVICE_V2] Updating state - id: {conversation_id}")
    
    conversation = db.query(QAConversationV2).filter(
        QAConversationV2.id == conversation_id
    ).first()
    
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    if test_cases is not None:
        conversation.test_cases = json.dumps(test_cases)
        log.debug(f"[CONVERSATION_SERVICE_V2] Updated test_cases - count: {len(test_cases)}")
    
    if test_results is not None:
        conversation.test_results = json.dumps(test_results)
        log.debug(f"[CONVERSATION_SERVICE_V2] Updated test_results - count: {len(test_results)}")
    
    if target_url is not None:
        conversation.target_url = target_url
    
    db.commit()
    db.refresh(conversation)
    
    return conversation


def get_conversation_state(conversation: QAConversationV2) -> dict:
    """Get parsed state from conversation"""
    return {
        "test_cases": json.loads(conversation.test_cases) if conversation.test_cases else None,
        "test_results": json.loads(conversation.test_results) if conversation.test_results else None
    }
