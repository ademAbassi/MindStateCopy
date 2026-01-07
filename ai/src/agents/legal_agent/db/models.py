# ai/src/agents/legal_agent/db/models.py
from datetime import datetime
from sqlalchemy import Column, Integer, Text, String, DateTime
from uuid import uuid4

from ai.src.data.base import Base


class TimestampMixin:
    """Mixin for created_at and updated_at timestamps."""
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class LegalConversation(Base, TimestampMixin):
    """
    Persistent conversation storage for legal agent.
    Replaces in-memory _state_store dict.
    """
    __tablename__ = "legal_conversations"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    title = Column(String, nullable=True)  # First 50 chars of first message
    
    # Workflow state (replaces in-memory ConversationState)
    stage = Column(String, default="collect_details")  # WorkflowStage value
    document_type = Column(String, nullable=True)
    document_details = Column(Text, default="")
    legal_context = Column(Text, default="")
    draft = Column(Text, default="")


class LegalAgentHistory(Base):
    """
    Model for legal_agent conversation history table.
    
    This table is automatically created by SQLChatMessageHistory
    from LangChain when initializing the chat history.
    """
    __tablename__ = "legal_agent"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)  # Links to LegalConversation.id
    message = Column(Text)  # JSON string containing LangChain message format
