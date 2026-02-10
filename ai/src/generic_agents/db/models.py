# ai/src/generic_agents/db/models.py
from datetime import datetime
from uuid import uuid4

from sqlalchemy import Column, DateTime, String, ForeignKey, Integer, Text, Boolean
from sqlalchemy.dialects.postgresql import JSONB, ARRAY
from sqlalchemy.orm import relationship

from  ai.src.data.base import Base

class TimestampMixin:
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
    
    # Vector store for conversation-specific files
    vector_store_id = Column(String, nullable=True)
    
    # Track OpenAI file IDs uploaded in this conversation
    openai_file_ids = Column(ARRAY(String), nullable=True, default=list)
    
    # Toggle: Enable access to all workspace files (default: only conversation files)
    enable_workspace_files = Column(Boolean, default=False)

    # ========== Memory Management (Summarization) ==========
    # Compressed conversation summary (updated every N messages)
    summary = Column(Text, nullable=True)
    
    # Extracted entities from summary: patient_ids, key facts, metadata
    summary_metadata = Column(JSONB, nullable=True, default=dict)
    
    # Track summarization progress
    last_summarized_at = Column(DateTime, nullable=True)
    summarized_message_count = Column(Integer, default=0)


class UserOAuthToken(Base, TimestampMixin):
    """
    Stores encrypted OAuth tokens for users per service provider.

    This allows the system to make API calls to OneDrive, Teams, etc.
    on behalf of authenticated users without storing credentials in plaintext.
    """
    __tablename__ = "user_oauth_tokens"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, nullable=False, index=True)  # Keycloak user ID
    provider = Column(String, nullable=False)  # 'microsoft', 'slack', etc.
    scope = Column(String, nullable=False)  # Space-separated scopes

    # Encrypted token data (encrypted with Fernet)
    access_token = Column(Text, nullable=False)  # Encrypted access token
    refresh_token = Column(Text, nullable=True)  # Encrypted refresh token
    expires_at = Column(DateTime, nullable=True)  # When access token expires

    # Additional metadata (optional)
    token_metadata = Column(JSONB, nullable=True, default=dict)  # Store extra info like token type


class GenericAgentHistory(Base, TimestampMixin):
    __tablename__ = "generic_agent_history"
    
    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)  # TODO: Links to Conversation.id
    message = Column(Text)  # Serialized message JSON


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
    openai_file_id = Column(String, nullable=True)  # OpenAI file ID for vector search
    file_size_bytes = Column(Integer, nullable=True)

    workspace = relationship("Workspace", back_populates="files")
