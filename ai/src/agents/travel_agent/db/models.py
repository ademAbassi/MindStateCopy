# ai/src/agents/travel_agent/db/models.py
from datetime import datetime
from sqlalchemy import Column, Integer, Text, String, DateTime
from uuid import uuid4

from ai.src.data.base import Base

class TimestampMixin:
    """Mixin for created_at and updated_at timestamps"""
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class TravelConversation(Base, TimestampMixin):
    """
    Persistent conversation storage for travel agent.
    """
    __tablename__ = "travel_conversations"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    title = Column(String)  # Summary or first message

class TravelChatHistory(Base):
    """
    Model for travel_agent conversation history table.
    
    This table is automatically created by SQLChatMessageHistory
    from LangChain when initializing the chat history.
    """
    __tablename__ = "travel_agent_chat"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)  # Links to TravelConversation.id
    message = Column(Text)  # JSON string containing LangChain message format
