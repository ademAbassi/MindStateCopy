# ai/src/generic_agents/db/models.py
from datetime import datetime
from uuid import uuid4

from sqlalchemy import Column, DateTime, String, ForeignKey
from sqlalchemy.dialects.postgresql import JSONB, ARRAY
from sqlalchemy.orm import relationship

from  ai.src.data.base import Base

class TimestampMixin:
    """Reusable timestamp columns."""

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class Conversation(Base, TimestampMixin):
    __tablename__ = "conversations"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    client_id = Column(String, nullable=False, index=True)
    workspace_id = Column(String, index=True)
    agent_id = Column(String)
    title = Column(String)
    messages = Column(ARRAY(JSONB), nullable=False, default=list)


class WorkspaceFile(Base, TimestampMixin):
    __tablename__ = "workspace_files"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    workspace_id = Column(
        String,
        ForeignKey("workspaces.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    filename = Column(String, nullable=False)
    content_type = Column(String, nullable=True)
    object_path = Column(String, nullable=False, unique=True)
    uploaded_by = Column(String, nullable=True, index=True)

    workspace = relationship("Workspace", back_populates="files")
