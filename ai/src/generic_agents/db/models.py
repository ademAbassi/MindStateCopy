# ai/src/generic_agents/db/models.py
from datetime import datetime
from uuid import uuid4

from sqlalchemy import Column, DateTime, String, ForeignKey, Integer, Text, Boolean, Float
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
    
    # Toggle: Enable GitHub MCP server (advanced GitHub tools)
    enable_github_mcp = Column(Boolean, default=False)

    # Toggle: Enable Outlook MCP server (advanced Outlook tools)
    enable_outlook_mcp = Column(Boolean, default=False)

    # Toggle: Enable Teams MCP server (advanced Teams tools)
    enable_teams_mcp = Column(Boolean, default=False)

    # Toggle: Enable SharePoint MCP server (advanced SharePoint tools)
    enable_sharepoint_mcp = Column(Boolean, default=False)

    # Sharing: whether any authenticated user with the link can view/fork this conversation
    is_shared = Column(Boolean, default=False, nullable=False)

    # Target repository for GitHub actions
    github_repo_url = Column(String, nullable=True)

    # ========== Memory Management (Summarization) ==========
    # Compressed conversation summary (updated every N messages)
    summary = Column(Text, nullable=True)
    
    # Extracted entities from summary: patient_ids, key facts, metadata
    summary_metadata = Column(JSONB, nullable=True, default=dict)
    
    # Track summarization progress
    last_summarized_at = Column(DateTime, nullable=True)
    summarized_message_count = Column(Integer, default=0)


class GenericAgentHistory(Base, TimestampMixin):
    __tablename__ = "generic_agent_history"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)  # TODO: Links to Conversation.id
    message = Column(Text)  # Serialized message JSON


class ScheduledAgentJob(Base, TimestampMixin):
    """
    A user-defined cron schedule that runs an agent on a recurring basis.
    The runner picks each due job, sends `prompt_template` (with optional
    {{variables}}) to the agent, and dispatches the result to `action_type`
    on `action_target` (e.g. post into a Slack channel, append to a
    conversation, send an email).
    """
    __tablename__ = "scheduled_agent_jobs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, nullable=False)
    user_id = Column(String, index=True, nullable=False)
    client_id = Column(String, index=True, nullable=True)

    # Which agent to run (FK to agents.id, integer; left non-FK so deletes
    # don't cascade silently in mixed-tenant data — we validate manually).
    agent_id = Column(Integer, index=True, nullable=False)

    # Cron expression (5 fields, e.g. "0 9 * * 1" = Mon 09:00). UTC.
    cron_expression = Column(String, nullable=False)
    timezone = Column(String, nullable=True, default="Europe/Paris")

    # Prompt sent to the agent every run (variables expanded by runner).
    prompt_template = Column(Text, nullable=False)

    # Where the result lands.
    action_type = Column(String, nullable=False, default="conversation")
    # values: "conversation" | "email" | "slack" | "teams" | "webhook" | "noop"
    action_target = Column(JSONB, nullable=True)
    # e.g. {"conversation_id": "...", "to": "x@y.com", "channel": "#alerts", "url": "..."}

    enabled = Column(Boolean, default=True, nullable=False)

    # Bookkeeping
    last_run_at = Column(DateTime, nullable=True)
    next_run_at = Column(DateTime, nullable=True)
    last_status = Column(String, nullable=True)        # success | error
    last_error = Column(Text, nullable=True)
    run_count = Column(Integer, nullable=False, default=0)


class AutomationWorkflow(Base, TimestampMixin):
    """
    Visual multi-step automation. The graph is stored as a node-link
    structure in `definition` (JSONB) — same shape React Flow uses on
    the frontend, so save/load is a straight round-trip.

    Execution is sequential for v0.1: the engine starts at the unique
    Trigger node, follows outgoing edges depth-first, and carries a
    shared context dict between nodes (so an Agent's output can be
    referenced by a downstream Condition or another Agent).
    """
    __tablename__ = "automation_workflows"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    user_id = Column(String, index=True, nullable=False)
    client_id = Column(String, index=True, nullable=True)

    definition = Column(JSONB, nullable=False, default=dict)   # {nodes: [...], edges: [...]}
    enabled = Column(Boolean, default=True, nullable=False)

    last_run_at = Column(DateTime, nullable=True)
    last_status = Column(String, nullable=True)        # success | error
    last_error = Column(Text, nullable=True)
    run_count = Column(Integer, nullable=False, default=0)


class AutomationWorkflowRun(Base):
    """Per-execution log row. Lets the user inspect what happened on each run."""
    __tablename__ = "automation_workflow_runs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    workflow_id = Column(
        Integer,
        ForeignKey("automation_workflows.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    started_at = Column(DateTime, default=datetime.utcnow, index=True)
    finished_at = Column(DateTime, nullable=True)
    status = Column(String, nullable=False, default="running")   # running|success|error
    trace = Column(JSONB, nullable=True)                         # list of {node_id, label, status, output, ms}
    error = Column(Text, nullable=True)


class AutomationRecipe(Base, TimestampMixin):
    """
    Conditional rule evaluated after every tool call:
        IF the agent calls `trigger_tool` AND its output matches `condition`
        THEN dispatch `action` (email / Slack / append to conversation / …).

    `condition_path`: dotted path into the JSON-parsed tool output, or
                      `$text` to match against the raw string output.
    `condition_operator`: eq | neq | gt | gte | lt | lte | contains | regex
    `condition_value`: stringified comparison value (cast at evaluation time)
    """
    __tablename__ = "automation_recipes"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, nullable=False)
    user_id = Column(String, index=True, nullable=False)
    client_id = Column(String, index=True, nullable=True)

    trigger_tool = Column(String, index=True, nullable=False)

    condition_path = Column(String, nullable=True)
    condition_operator = Column(String, nullable=False, default="contains")
    condition_value = Column(Text, nullable=True)

    action_type = Column(String, nullable=False, default="noop")
    action_target = Column(JSONB, nullable=True)
    # Templated message body sent on fire; supports {{tool.path}} / {{value}}
    action_template = Column(Text, nullable=True)

    enabled = Column(Boolean, default=True, nullable=False)

    # Bookkeeping
    last_fired_at = Column(DateTime, nullable=True)
    last_status = Column(String, nullable=True)        # success | error
    last_error = Column(Text, nullable=True)
    fire_count = Column(Integer, nullable=False, default=0)


class AgentWebhook(Base, TimestampMixin):
    """
    A user-owned webhook URL that triggers an agent run when an external
    system POSTs to it. The token is unguessable (32 hex chars) and is
    the only thing in the public URL — no other auth required.
    Optional `secret` enables HMAC signature verification for stronger
    guarantees against replay / spoofing.
    """
    __tablename__ = "agent_webhooks"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, nullable=False)
    user_id = Column(String, index=True, nullable=False)
    client_id = Column(String, index=True, nullable=True)
    agent_id = Column(Integer, index=True, nullable=False)

    token = Column(String, unique=True, index=True, nullable=False)   # opaque path component
    secret = Column(String, nullable=True)                            # optional HMAC shared secret

    # Prompt template; can reference {{payload.foo}} / {{header.bar}}
    prompt_template = Column(Text, nullable=False)

    # Where the result lands (same enum as ScheduledAgentJob)
    action_type = Column(String, nullable=False, default="noop")
    action_target = Column(JSONB, nullable=True)

    enabled = Column(Boolean, default=True, nullable=False)

    # Bookkeeping
    last_called_at = Column(DateTime, nullable=True)
    last_status = Column(String, nullable=True)        # success | error
    last_error = Column(Text, nullable=True)
    call_count = Column(Integer, nullable=False, default=0)


class AgentActionLog(Base):
    """
    Audit trail row: one record per tool invocation made by an agent during
    a conversation. Used by the super-admin audit page to answer "who did
    what, when, with which inputs, and did it succeed?".
    """
    __tablename__ = "agent_action_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    conversation_id = Column(String, index=True, nullable=True)
    user_id = Column(String, index=True, nullable=False)
    client_id = Column(String, index=True, nullable=True)

    tool_name = Column(String, nullable=False, index=True)
    tool_args = Column(JSONB, nullable=True)        # full input args
    result_summary = Column(Text, nullable=True)    # truncated output preview
    status = Column(String, nullable=False, default="success", index=True)  # success | error
    error_message = Column(Text, nullable=True)
    duration_ms = Column(Integer, nullable=True)


class ConversationFeedback(Base, TimestampMixin):
    """
    User feedback on an assistant answer. Super-admins use this to spot
    weak answers, broken workflows, and model quality issues.
    """
    __tablename__ = "conversation_feedback"

    id = Column(Integer, primary_key=True, autoincrement=True)
    conversation_id = Column(String, ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String, index=True, nullable=False)
    client_id = Column(String, index=True, nullable=True)
    workspace_id = Column(String, index=True, nullable=True)
    agent_id = Column(String, nullable=True, index=True)
    feedback = Column(String, nullable=False, index=True)  # like | dislike
    message_index = Column(Integer, nullable=True)
    user_prompt = Column(Text, nullable=True)
    assistant_response = Column(Text, nullable=True)


class MessageComment(Base, TimestampMixin):
    """
    User-authored comment attached to a specific message (by index) of a
    conversation. Used for collaborative review of shared/forked threads.
    """
    __tablename__ = "message_comments"

    id = Column(Integer, primary_key=True, autoincrement=True)
    conversation_id = Column(
        String,
        ForeignKey("conversations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    message_index = Column(Integer, nullable=False, index=True)
    user_id = Column(String, nullable=False, index=True)
    author_name = Column(String, nullable=True)
    body = Column(Text, nullable=False)


class UserMemory(Base, TimestampMixin):
    """
    Durable assistant memory, scoped so one client/workspace/agent can never
    leak into another context.
    """
    __tablename__ = "user_memories"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String, nullable=False, index=True)
    client_id = Column(String, nullable=True, index=True)
    workspace_id = Column(String, nullable=True, index=True)
    agent_id = Column(String, nullable=True, index=True)
    type = Column(String, nullable=False, index=True)  # preference | fact | instruction | project_context
    content = Column(Text, nullable=False)
    confidence = Column(Float, nullable=False, default=0.75)
    source_conversation_id = Column(String, nullable=True, index=True)
    last_used_at = Column(DateTime, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True, index=True)


class ConversationAsset(Base, TimestampMixin):
    """Files generated by tools during a conversation (DOCX/PDF/XLSX/CSV/PNG…).

    One row per generated artifact so the user can later open a "Fichiers
    générés" panel for the conversation and re-download anything in 1 click.
    """
    __tablename__ = "conversation_assets"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    conversation_id = Column(
        String,
        ForeignKey("conversations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(String, index=True, nullable=False)
    filename = Column(String, nullable=False)         # on-disk filename, used for download URL
    title = Column(String, nullable=True)             # human title (from tool input)
    format = Column(String, nullable=False)           # docx | pdf | xlsx | csv | png | …
    size_bytes = Column(Integer, nullable=True)
    download_url = Column(Text, nullable=True)        # absolute URL the SPA can hit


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
