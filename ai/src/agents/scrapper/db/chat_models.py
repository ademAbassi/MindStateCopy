# ai/src/agents/scrapper/db/chat_models.py
from datetime import datetime
from sqlalchemy import Column, Integer, Text, String, DateTime
from sqlalchemy.sql import func
from uuid import uuid4

from ai.src.data.base import Base


class TimestampMixin:
    """Mixin for created_at and updated_at timestamps"""
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class TenderConversation(Base, TimestampMixin):
    """
    Persistent conversation storage for tender chat agent.
    Replaces in-memory SESSIONS dict.
    """
    __tablename__ = "tender_conversations"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    title = Column(String)  # Auto-generated conversation title


class TenderChatHistory(Base):
    """
    Model for tender_chat conversation history table.
    
    This table is automatically populated by SQLChatMessageHistory
    from LangChain when interacting with the chat history.
    """
    __tablename__ = "tender_chat"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)  # Links to TenderConversation.id
    message = Column(Text)  # JSON string containing LangChain message format
    created_at = Column(DateTime, server_default=func.now())

