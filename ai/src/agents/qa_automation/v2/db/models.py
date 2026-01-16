# ai/src/agents/qa_automation/v2/db/models.py
from datetime import datetime
from uuid import uuid4
from sqlalchemy import Column, Integer, Text, String, DateTime

from ai.src.data.base import Base


class TimestampMixin:
    """Mixin for created_at and updated_at timestamps"""
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class QAConversationV2(Base, TimestampMixin):
    """
    Persistent conversation storage for QA automation v2 (MCP-based) agent.
    Replaces in-memory SESSIONS_V2 dict.
    """
    __tablename__ = "qa_conversations_v2"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    title = Column(String)  # First 50 chars of first message
    target_url = Column(String, nullable=True)  # URL being tested

    test_cases = Column(Text, nullable=True)     # JSON: list of test cases
    test_results = Column(Text, nullable=True)   # JSON: test execution results


class QAChatHistoryV2(Base):
    """
    Model for qa_automation_v2 conversation history table.
    This table is for the MCP-based V2 agent.
    """
    __tablename__ = "qa_chat_v2"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)  # Links to QAConversationV2.id
    message = Column(Text)  # JSON string containing LangChain message format
