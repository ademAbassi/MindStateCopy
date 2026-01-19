# ai/src/agents/travel_agent/db/models.py

from datetime import datetime
from uuid import uuid4

from sqlalchemy import Column, Integer, String, DateTime, Text
from sqlalchemy.dialects.postgresql import UUID, JSONB

from ai.src.data.base import Base


class TimestampMixin:
    """Mixin for created_at and updated_at timestamps"""
    created_at = Column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
    )
    updated_at = Column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )


class TravelConversation(Base, TimestampMixin):
    """
    Persistent conversation storage for travel agent.
    """
    __tablename__ = "travel_conversations"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid4,
    )
    user_id = Column(String, nullable=False, index=True)
    title = Column(String, nullable=True)


class TravelChatHistory(Base):
    """
    LangChain-compatible conversation history table.

    ⚠️ Do NOT rename columns without overriding SQLChatMessageHistory.
    """
    __tablename__ = "travel_agent_chat"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, nullable=False, index=True)

    # LangChain stores ONE message per row
    message = Column(JSONB, nullable=False)
