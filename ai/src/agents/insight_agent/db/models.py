import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, DateTime, JSON

from ai.src.data.db import Base


class InsightChat(Base):
    __tablename__ = "market_chats"

    id = Column(Integer, primary_key=True)
    session_id = Column(
        String,
        nullable=False,
        index=True,
        default=lambda: str(uuid.uuid4()),
    )
    msgs = Column(JSON, nullable=False, default=list)

    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
