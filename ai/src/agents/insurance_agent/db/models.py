# ai/src/agents/insurance_agent/db/models.py
from datetime import datetime
from sqlalchemy import Column, Integer, Text, String, DateTime
from uuid import uuid4

from ai.src.data.base import Base


class TimestampMixin:
    """Mixin for created_at and updated_at timestamps"""
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class InsuranceConversation(Base, TimestampMixin):
    """
    Persistent conversation storage for insurance chat agent.
    """
    __tablename__ = "insurance_conversations"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    title = Column(String)
    
    # File handling - MinIO paths (persistent storage)
    uploaded_file_path = Column(String, nullable=True)
    uploaded_filename = Column(String, nullable=True)
    edited_file_path = Column(String, nullable=True)


class InsuranceChatHistory(Base):
    """
    Model for insurance_chat conversation history table.
    """
    __tablename__ = "insurance_chat"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)  # Links to InsuranceConversation.id
    message = Column(Text)  # JSON string containing LangChain message format
