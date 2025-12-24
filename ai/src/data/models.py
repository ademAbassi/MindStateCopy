"""Database models and shared Pydantic schemas."""

from __future__ import annotations
from sqlalchemy.orm import relationship
from datetime import datetime
from typing import Optional
from uuid import uuid4

from pydantic import BaseModel, EmailStr
from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    DateTime,
    Float,
    Integer,
    String,
    Text,
    UniqueConstraint,
    ForeignKey,
)
from sqlalchemy.orm import declarative_base
from sqlalchemy.dialects.postgresql import JSONB, ARRAY


Base = declarative_base()


class TimestampMixin:
    """Reusable timestamp columns."""

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class Agent(Base, TimestampMixin):
    __tablename__ = "agents"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, nullable=False)
    description = Column(Text)
    base_prompt = Column(Text, nullable=False)
    temperature = Column(Float, default=0.7)
    client_id = Column(String)
    workspace_id = Column(String)
    user_id = Column(String, index=True)


class UserModel(Base, TimestampMixin):
    __tablename__ = "users"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    first_name = Column(String)
    last_name = Column(String)
    email = Column(String, unique=True, index=True)
    phone = Column(String)
    status = Column(String, default="offline")
    last_connection = Column(DateTime, default=datetime.utcnow)
    role = Column(String, default="user")           # e.g. "user", "admin", ...
    profile_image = Column(String, nullable=True)   # store filename or URL
    client_id = Column(
        String,
        ForeignKey("clients.id", ondelete="SET NULL"),
        index=True,
        nullable=True
    )


class Client(Base, TimestampMixin):
    __tablename__ = "clients"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    name = Column(String, unique=True, nullable=False)
    prompt = Column(Text)
    selected_workspace_id = Column(String)


class Workspace(Base, TimestampMixin):
    __tablename__ = "workspaces"

    id = Column(String, primary_key=True)
    name = Column(String, nullable=False)
    description = Column(Text)
    user_id = Column(String, index=True)
    # 🔹 NEW: relation to stored files
    files = relationship(
        "WorkspaceFile",
        back_populates="workspace",
        cascade="all, delete-orphan",
    )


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


class OpenAIUsage(Base, TimestampMixin):
    __tablename__ = "openai_usage"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(String, index=True, nullable=False)
    model = Column(String, nullable=False)
    usage_type = Column(String, nullable=False)  # "chat" or "embedding"
    input_tokens = Column(Integer, nullable=False)
    output_tokens = Column(Integer)
    cost_usd = Column(Float, nullable=False)
    timestamp = Column(DateTime, default=datetime.utcnow)


class DefaultModelSetting(Base, TimestampMixin):
    __tablename__ = "default_llm_settings"
    __table_args__ = (UniqueConstraint("scope", "scope_id", name="uq_llm_scope"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    scope = Column(String, nullable=False)
    scope_id = Column(String, nullable=False)
    model = Column(String, nullable=False)


class WebhookSubscription(Base, TimestampMixin):
    __tablename__ = "webhook_subscriptions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String, nullable=False)
    url = Column(String, nullable=False)
    events = Column(JSON, nullable=False, default=list)


class Conversation(Base, TimestampMixin):
    __tablename__ = "conversations"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)
    client_id = Column(String, nullable=False, index=True)
    workspace_id = Column(String, index=True)
    agent_id = Column(String)
    title = Column(String)
    messages = Column(ARRAY(JSONB), nullable=False, default=list)


class UserProfileModel(Base, TimestampMixin):
    __tablename__ = "user_profiles"

    user_id = Column(String, primary_key=True)
    display_name = Column(String)
    locale = Column(String, default="en")
    notifications_enabled = Column(Boolean, default=True)
    default_workspace_id = Column(String)
    default_agent_id = Column(String)
    default_model = Column(String)


class UserCreate(BaseModel):
    """Schema for creating a user via the API."""

    id: str | None = None
    first_name: str
    last_name: str
    email: EmailStr
    phone: Optional[str] = None
    prompt: Optional[str] = None
    selected_agent: Optional[str] = None


class MessageRequest(BaseModel):
    user_id: str
    user_message: str
