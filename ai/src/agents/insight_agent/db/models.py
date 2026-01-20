# ai/src/agents/insight_agent/db/models.py
import uuid

from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, DateTime, JSON, Text
from sqlalchemy.ext.mutable import MutableList

from ai.src.data.db import Base


class TimestampMixin:
    """Mixin for created_at and updated_at timestamps"""
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class InsightConversation(Base, TimestampMixin):
    """
    Persistent conversation storage for Insight Agent.
    Replaces the old InsightChat model.
    """
    __tablename__ = "insight_conversations"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, nullable=False, index=True)
    title = Column(String, nullable=True)
    msgs = Column(MutableList.as_mutable(JSON), nullable=False, default=lambda: [])
    latest_report_html = Column(Text, nullable=True)
