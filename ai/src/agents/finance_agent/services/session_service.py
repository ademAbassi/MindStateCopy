# ai/src/agents/finance_agent/services/session_service.py
from typing import Dict, Tuple
from dataclasses import dataclass
from datetime import datetime
from ..utils.logger import log

@dataclass
class ConversationState:
    session_id: str
    payload: Dict = None
    kpis: Dict = None
    created_at: datetime = None
    updated_at: datetime = None

class SessionService:
    _state_store: Dict[str, ConversationState] = {}

    def get_state(self, session_id: str) -> ConversationState:
        """Get or create state for a session."""
        if session_id not in self._state_store:
            self._state_store[session_id] = ConversationState(session_id=session_id)
        return self._state_store[session_id]

    def update_state(self, session_id: str, **kwargs) -> ConversationState:
        """Update state fields for a session."""
        state = self.get_state(session_id)
        now = datetime.utcnow()
        for key, value in kwargs.items():
            if hasattr(state, key):
                setattr(state, key, value)
        state.updated_at = now
        if state.created_at is None:
            state.created_at = now
        log.info(f"Updated state for session {session_id}")
        return state

    def reset_state(self, session_id: str):
        """Reset state for a session."""
        if session_id in self._state_store:
            del self._state_store[session_id]
            log.info(f"Reset state for session {session_id}")

    # CRUD wrappers for finance context
    def get_session_data(self, session_id: str) -> Tuple[dict, dict]:
        """Fetch payload and KPIs for session_id"""
        state = self.get_state(session_id)
        return state.payload or {}, state.kpis or {}

    def create_or_update_session(self, session_id: str, payload: dict, kpis: dict):
        """Create or update session data"""
        self.update_state(
            session_id,
            payload=payload,
            kpis=kpis
        )