# ai/src/platform_core/db/models.py
from sqlalchemy.orm import relationship
from datetime import datetime
from typing import Optional
from uuid import uuid4
from pydantic import BaseModel, EmailStr
from sqlalchemy import JSON, Boolean, Column, DateTime, Float, Integer, String, Text, UniqueConstraint, ForeignKey, text

from ai.src.data.base import Base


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
    shares = relationship("AgentShare", back_populates="agent", cascade="all, delete-orphan")


class AgentShare(Base, TimestampMixin):
    __tablename__ = "agent_shares"
    __table_args__ = (
        UniqueConstraint("agent_id", "target_user_id", name="uq_agent_share_target"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    agent_id = Column(Integer, ForeignKey("agents.id", ondelete="CASCADE"), nullable=False, index=True)
    owner_user_id = Column(String, nullable=False, index=True)
    target_user_id = Column(String, nullable=False, index=True)
    created_by_user_id = Column(String, nullable=False, index=True)
    access_level = Column(String, nullable=False, default="use")

    agent = relationship("Agent", back_populates="shares")


class UserModel(Base, TimestampMixin):
    __tablename__ = "users"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    first_name = Column(String)
    last_name = Column(String)
    email = Column(String, unique=True, index=True)
    phone = Column(String)
    job_title = Column(String, nullable=True)   # e.g. "CEO", "CFO", "Directeur Commercial"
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

    # 📋 SaaS plan: "starter", "pro", "enterprise", or null (admin/internal)
    plan = Column(String, nullable=True)

    # 🔐 ABAC / Usage control
    requests = Column(Integer, nullable=False, default=0)
    requests_limit = Column(Integer, nullable=False, default=1000, server_default=text("1000"))

    # 💰 Cost model (DOUBLE PRECISION)
    costs = Column(Float, nullable=False, default=0.0)
    costs_limit = Column(Float, nullable=False, default=5.0, server_default=text("5.0"))

    # 🔒 FINAL FK RULES
    default_workspace_id = Column(
        String,
        ForeignKey(
            "workspaces.id",
            ondelete="RESTRICT",
            onupdate="CASCADE",
        ),
        index=True,
        nullable=True,
    )

    # Relationship (NO cascade here – DB handles integrity)
    default_workspace = relationship(
        "Workspace",
        foreign_keys=[default_workspace_id],
        lazy="joined",
    )


class PlatformFeatureAccess(Base, TimestampMixin):
    __tablename__ = "platform_feature_access"
    __table_args__ = (
        UniqueConstraint("user_id", "feature_key", "resource_id", name="uq_platform_feature_access"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String, nullable=False, index=True)
    feature_key = Column(String, nullable=False, index=True)
    resource_id = Column(String, nullable=False, default="*", server_default="*")
    granted_by_user_id = Column(String, nullable=True, index=True)


class Client(Base, TimestampMixin):
    __tablename__ = "clients"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    name = Column(String, unique=True, nullable=False)
    prompt = Column(Text)
    selected_workspace_id = Column(String)

    # ── Branding (white-label per client) ────────────────────────────
    display_name = Column(String, nullable=True)        # e.g. "Amen Bank"
    logo_filename = Column(String, nullable=True)       # full wordmark, sidebar open
    icon_filename = Column(String, nullable=True)       # square icon, sidebar collapsed
    logo_scale = Column(Integer, nullable=True)         # percent, sidebar open
    logo_offset_x = Column(Integer, nullable=True)      # px, sidebar open
    logo_offset_y = Column(Integer, nullable=True)      # px, sidebar open
    icon_scale = Column(Integer, nullable=True)         # percent, sidebar collapsed
    icon_offset_x = Column(Integer, nullable=True)      # px, sidebar collapsed
    icon_offset_y = Column(Integer, nullable=True)      # px, sidebar collapsed
    primary_color = Column(String, nullable=True)       # HEX, main brand color
    accent_color = Column(String, nullable=True)        # HEX, secondary
    gradient_from = Column(String, nullable=True)       # HEX, gradient start
    gradient_to = Column(String, nullable=True)         # HEX, gradient end


class Workspace(Base, TimestampMixin):
    __tablename__ = "workspaces"

    id = Column(String, primary_key=True)
    name = Column(String, nullable=False)
    description = Column(Text)
    user_id = Column(String, index=True)
    vector_store_id = Column(String, nullable=True)  # OpenAI vector store for all workspace files
    files = relationship(
        "WorkspaceFile",
        back_populates="workspace",
        cascade="all, delete-orphan",
    )


class LlmUsage(Base, TimestampMixin):
    __tablename__ = "llm_usage"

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


class UserProfileModel(Base, TimestampMixin):
    __tablename__ = "user_profiles"

    user_id = Column(String, primary_key=True)
    display_name = Column(String)
    locale = Column(String, default="en")
    notifications_enabled = Column(Boolean, default=True)
    default_workspace_id = Column(String)
    default_agent_id = Column(String)
    default_model = Column(String)
    prefer_original_language = Column(Boolean, default=True)

    # ── Connectors ──────────────────────────────────────────────────
    connector_outlook = Column(Boolean, default=False)
    connector_teams = Column(Boolean, default=False)
    connector_sharepoint = Column(Boolean, default=False)
    connector_slack = Column(Boolean, default=False)
    connector_github = Column(Boolean, default=False)
    connector_google_drive = Column(Boolean, default=False)
    connector_gmail = Column(Boolean, default=False)

    # ── Microsoft 365 OAuth tokens (per-user delegated access) ───
    microsoft_access_token = Column(Text, nullable=True)
    microsoft_refresh_token = Column(Text, nullable=True)
    microsoft_token_expiry = Column(DateTime, nullable=True)
    microsoft_email = Column(String, nullable=True)


class UserCreate(BaseModel):
    """Schema for creating a user via the API."""

    id: str | None = None
    first_name: str
    last_name: str
    email: EmailStr
    phone: Optional[str] = None
    prompt: Optional[str] = None
    selected_agent: Optional[str] = None
    prefer_original_language: bool | None = True


class AgentTeam(Base, TimestampMixin):
    __tablename__ = "agent_teams"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, nullable=False)
    description = Column(Text)
    user_id = Column(String, nullable=False, index=True)
    workspace_id = Column(String, nullable=True)

    members = relationship("AgentTeamMember", back_populates="team", cascade="all, delete-orphan")
    connections = relationship("AgentTeamConnection", back_populates="team", cascade="all, delete-orphan")
    shares = relationship("AgentTeamShare", back_populates="team", cascade="all, delete-orphan")


class AgentTeamShare(Base, TimestampMixin):
    __tablename__ = "agent_team_shares"
    __table_args__ = (
        UniqueConstraint("team_id", "target_user_id", name="uq_agent_team_share_target"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    team_id = Column(Integer, ForeignKey("agent_teams.id", ondelete="CASCADE"), nullable=False, index=True)
    owner_user_id = Column(String, nullable=False, index=True)
    target_user_id = Column(String, nullable=False, index=True)
    created_by_user_id = Column(String, nullable=False, index=True)
    access_level = Column(String, nullable=False, default="use")

    team = relationship("AgentTeam", back_populates="shares")


class AgentTeamMember(Base, TimestampMixin):
    __tablename__ = "agent_team_members"

    id = Column(Integer, primary_key=True, autoincrement=True)
    team_id = Column(Integer, ForeignKey("agent_teams.id", ondelete="CASCADE"), nullable=False, index=True)
    agent_id = Column(Integer, ForeignKey("agents.id", ondelete="CASCADE"), nullable=False)
    position_x = Column(Float, default=0.0)
    position_y = Column(Float, default=0.0)
    role = Column(String, nullable=True)
    execution_order = Column(Integer, default=0)

    team = relationship("AgentTeam", back_populates="members")
    agent = relationship("Agent")


class AgentTeamConnection(Base, TimestampMixin):
    __tablename__ = "agent_team_connections"

    id = Column(Integer, primary_key=True, autoincrement=True)
    team_id = Column(Integer, ForeignKey("agent_teams.id", ondelete="CASCADE"), nullable=False, index=True)
    from_member_id = Column(Integer, ForeignKey("agent_team_members.id", ondelete="CASCADE"), nullable=False)
    to_member_id = Column(Integer, ForeignKey("agent_team_members.id", ondelete="CASCADE"), nullable=False)

    team = relationship("AgentTeam", back_populates="connections")
    from_member = relationship("AgentTeamMember", foreign_keys=[from_member_id])
    to_member = relationship("AgentTeamMember", foreign_keys=[to_member_id])


class AgentTeamRun(Base, TimestampMixin):
    __tablename__ = "agent_team_runs"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    team_id = Column(Integer, ForeignKey("agent_teams.id", ondelete="CASCADE"), nullable=False, index=True)
    conversation_id = Column(String, nullable=True, index=True)
    user_id = Column(String, nullable=False, index=True)
    user_message = Column(Text, nullable=True)
    status = Column(String, nullable=False, default="running")  # running | success | error | aborted
    error = Column(Text, nullable=True)
    total_input_tokens = Column(Integer, nullable=False, default=0)
    total_output_tokens = Column(Integer, nullable=False, default=0)
    total_cost_usd = Column(Float, nullable=False, default=0.0)
    started_at = Column(DateTime, nullable=True)
    finished_at = Column(DateTime, nullable=True)

    steps = relationship("AgentTeamRunStep", back_populates="run", cascade="all, delete-orphan", order_by="AgentTeamRunStep.id")


class AgentTeamRunStep(Base, TimestampMixin):
    __tablename__ = "agent_team_run_steps"

    id = Column(Integer, primary_key=True, autoincrement=True)
    run_id = Column(String, ForeignKey("agent_team_runs.id", ondelete="CASCADE"), nullable=False, index=True)
    member_id = Column(Integer, nullable=True)
    agent_id = Column(Integer, nullable=True)
    agent_name = Column(String, nullable=True)
    role = Column(String, nullable=True)
    execution_order = Column(Integer, nullable=True)
    status = Column(String, nullable=False, default="pending")  # pending | running | success | error | skipped
    input = Column(Text, nullable=True)
    output = Column(Text, nullable=True)
    error = Column(Text, nullable=True)
    input_tokens = Column(Integer, nullable=False, default=0)
    output_tokens = Column(Integer, nullable=False, default=0)
    latency_ms = Column(Integer, nullable=True)
    started_at = Column(DateTime, nullable=True)
    finished_at = Column(DateTime, nullable=True)

    run = relationship("AgentTeamRun", back_populates="steps")


class EmailContact(Base, TimestampMixin):
    __tablename__ = "email_contacts"
    __table_args__ = (
        UniqueConstraint("user_id", "email", name="uq_user_email_contact"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String, nullable=False, index=True)
    name = Column(String, nullable=True)
    email = Column(String, nullable=False)
    company = Column(String, nullable=True)
    label = Column(String, nullable=True)          # e.g. "Client", "Fournisseur", "Interne"
    usage_count = Column(Integer, nullable=False, default=0)
    last_used_at = Column(DateTime, nullable=True)


class PendingRegistration(Base, TimestampMixin):
    """Tracks SaaS signup requests pending payment verification."""
    __tablename__ = "pending_registrations"

    id = Column(Integer, primary_key=True, autoincrement=True)
    first_name = Column(String, nullable=False)
    last_name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False, index=True)
    company = Column(String, nullable=True)
    plan = Column(String, nullable=False, default="starter")
    amount = Column(String, nullable=False, default="79")
    payment_method = Column(String, nullable=True)       # "virement" or "especes"
    status = Column(String, nullable=False, default="pending")  # pending, activated, rejected
    keycloak_user_id = Column(String, nullable=True)
    activated_at = Column(DateTime, nullable=True)
    notes = Column(Text, nullable=True)                  # admin notes


class MessageRequest(BaseModel):
    user_id: str
    user_message: str
