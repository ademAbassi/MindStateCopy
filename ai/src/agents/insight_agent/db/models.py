# ai/src/agents/insight_agent/db/models.py
import uuid

from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, DateTime, Text

from ai.src.data.db import Base


class TimestampMixin:
    """Mixin for created_at and updated_at timestamps"""
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class InsightConversation(Base, TimestampMixin):
    """Conversation metadata for Insight Agent."""
    __tablename__ = "insight_conversations"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, nullable=False, index=True)
    title = Column(String, nullable=True)
    latest_report_html = Column(Text, nullable=True)
    latest_swot_html = Column(Text, nullable=True)
    latest_chart_html = Column(Text, nullable=True)  # Interactive Altair charts
    latest_chart_image = Column(Text, nullable=True)  # Static charts as base64 PNG


class InsightChatHistory(Base):
    """
    Chat message history for Insight Agent.
    Auto-created by SQLChatMessageHistory, but defined here for documentation.
    """
    __tablename__ = "insight_chat"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)  # Links to InsightConversation.id
    message = Column(Text)  # JSON string containing LangChain message format

