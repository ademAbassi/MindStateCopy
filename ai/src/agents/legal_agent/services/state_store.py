# ai/src/agents/legal_agent/services/state_store.py
from dataclasses import dataclass
from sqlalchemy.orm import Session
from typing import Optional

from ..db.models import LegalConversation
from ..utils.logger import log
from ..workflow import WorkflowStage


@dataclass
class ConversationState:
    """State for document generation workflow."""
    stage: WorkflowStage = WorkflowStage.COLLECT_DETAILS
    document_type: Optional[str] = None
    document_details: str = ""
    legal_context: str = ""
    draft: str = ""
    session_id: str = ""


def get_state(conversation_id: str, db: Session) -> ConversationState:
    """Load state from database."""
    conv = db.get(LegalConversation, conversation_id)
    if not conv:
        log.warning(f"[STATE_STORE] Conversation not found: {conversation_id}")
        raise ValueError(f"Conversation not found: {conversation_id}")
    
    log.info(f"[STATE_STORE] Loaded state for conversation: {conversation_id}, stage: {conv.stage}")
    
    return ConversationState(
        stage=WorkflowStage(conv.stage),
        document_type=conv.document_type,
        document_details=conv.document_details or "",
        legal_context=conv.legal_context or "",
        draft=conv.draft or "",
        session_id=conv.id
    )


def update_state(conversation_id: str, db: Session, **kwargs) -> ConversationState:
    """Update state in database."""
    conv = db.get(LegalConversation, conversation_id)
    if not conv:
        raise ValueError(f"Conversation not found: {conversation_id}")
    
    for key, value in kwargs.items():
        if hasattr(conv, key):
            # Convert WorkflowStage enum to string for storage
            if key == "stage" and isinstance(value, WorkflowStage):
                value = value.value
            setattr(conv, key, value)
    
    db.commit()
    db.refresh(conv)
    
    log.info(f"[STATE_STORE] Updated state for conversation: {conversation_id}, fields: {list(kwargs.keys())}")
    
    return get_state(conversation_id, db)


def reset_state(conversation_id: str, db: Session) -> None:
    """Reset workflow state fields (but keep conversation record)."""
    conv = db.get(LegalConversation, conversation_id)
    if conv:
        conv.stage = WorkflowStage.COLLECT_DETAILS.value
        conv.document_type = None
        conv.document_details = ""
        conv.legal_context = ""
        conv.draft = ""
        db.commit()
        log.info(f"[STATE_STORE] Reset state for conversation: {conversation_id}")

