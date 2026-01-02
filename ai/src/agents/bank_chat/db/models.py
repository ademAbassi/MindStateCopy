# ai/src/agents/bank_chat/db/models.py
from datetime import datetime
from sqlalchemy import Column, Integer, Text, String, DateTime
from uuid import uuid4

from ai.src.data.base import Base


class TimestampMixin:
    """Mixin for created_at and updated_at timestamps"""
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class BankConversation(Base, TimestampMixin):
    """
    Persistent conversation storage for bank chat agent.
    Replaces in-memory SESSIONS dict.
    """
    __tablename__ = "bank_conversations"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    title = Column(String)  # First 50 chars of first message
    
    # File handling - MinIO paths (persistent storage)
    uploaded_file_path = Column(String, nullable=True)   # bank_chat_files/{conv_id}/original.docx
    uploaded_filename = Column(String, nullable=True)    # Original filename for Content-Disposition
    edited_file_path = Column(String, nullable=True)     # bank_chat_files/{conv_id}/edited.docx


class BankChatHistory(Base):
    """
    Model for bank_chat conversation history table.
    
    This table is automatically created by SQLChatMessageHistory
    from LangChain when initializing the chat history.
    """
    __tablename__ = "bank_chat"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)  # Links to BankConversation.id
    message = Column(Text)  # JSON string containing LangChain message format
