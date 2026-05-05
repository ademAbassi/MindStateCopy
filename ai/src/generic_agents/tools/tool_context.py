"""
Per-request context propagated from the chat service down into LangChain
tools. Tools use this to persist generated artifacts against the current
conversation without having conversation_id passed through every signature.
"""
from contextvars import ContextVar
from typing import Optional

current_conversation_id: ContextVar[Optional[str]] = ContextVar(
    "current_conversation_id", default=None
)
current_user_id: ContextVar[Optional[str]] = ContextVar(
    "current_user_id", default=None
)
