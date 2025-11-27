# ai/src/agents/legal_agent/services/state_store.py
from typing import Dict, Optional
from dataclasses import dataclass


@dataclass
class ConversationState:
    """State for document generation workflow."""
    stage: str = "collect_details"  # collect_details → search → draft → await_approval → save → finished
    document_type: Optional[str] = None
    document_details: str = ""
    legal_context: str = ""
    draft: str = ""
    session_id: str = ""


# In-memory state store (session_id → state)
_state_store: Dict[str, ConversationState] = {}


def get_state(session_id: str) -> ConversationState:
    """Get or create state for a session."""
    if session_id not in _state_store:
        _state_store[session_id] = ConversationState(session_id=session_id)
    return _state_store[session_id]


def update_state(session_id: str, **kwargs) -> ConversationState:
    """Update state fields for a session."""
    state = get_state(session_id)
    for key, value in kwargs.items():
        if hasattr(state, key):
            setattr(state, key, value)
    return state


def reset_state(session_id: str):
    """Reset state for a session."""
    if session_id in _state_store:
        del _state_store[session_id]
