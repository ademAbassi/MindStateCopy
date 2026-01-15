# ai/src/agents/qa_automation/v1/db/models.py
from datetime import datetime
from sqlalchemy import Column, Integer, Text, String, DateTime
from uuid import uuid4

from ai.src.data.base import Base


class TimestampMixin:
    """Mixin for created_at and updated_at timestamps"""
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class QAConversation(Base, TimestampMixin):
    """
    Persistent conversation storage for QA automation agent.
    Replaces in-memory SESSIONS dict.
    """
    __tablename__ = "qa_conversations"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    title = Column(String)  # First 50 chars of first message
    target_url = Column(String, nullable=True)  # URL being tested
    
    # Persisted state (JSON serialized)
    test_cases = Column(Text, nullable=True)     # JSON: list of test cases
    selenium_code = Column(Text, nullable=True)  # Generated Selenium code
    test_results = Column(Text, nullable=True)   # JSON: test execution results


class QAChatHistory(Base):
    """
    Model for qa_automation v1 conversation history table.
    
    This table is automatically created by SQLChatMessageHistory
    from LangChain when initializing the chat history.
    """
    __tablename__ = "qa_chat"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)  # Links to QAConversation.id
    message = Column(Text)  # JSON string containing LangChain message format
