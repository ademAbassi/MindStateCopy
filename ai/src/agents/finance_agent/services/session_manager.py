# ai/src/agents/finance_agent/services/session_manager.py
from typing import Dict, Optional
from datetime import datetime, timedelta, timezone
from threading import Lock
from ..utils.logger import log

# Module-level storage
_active_sessions: Dict[str, Dict] = {}
_lock = Lock()


def create_session(session_id: str, agent, file_id: str) -> Dict:
    """ Create new session (called only from /initialize endpoint) """
    with _lock:
        if session_id in _active_sessions:
            raise ValueError(f"Session {session_id} already exists")
        
        session = {
            "session_id": session_id,
            "agent": agent,
            "file_id": file_id,
            "created_at": lambda: datetime.now(timezone.utc),
            "last_accessed": lambda: datetime.now(timezone.utc)
        }
        
        _active_sessions[session_id] = session
        log.info(f"Created session {session_id} for file {file_id}")
        return session


def get_session(session_id: str) -> Optional[Dict]:
    """ Get session by ID (updates last_accessed) """
    with _lock:
        session = _active_sessions.get(session_id)
        if session:
            session["last_accessed"] = lambda: datetime.now(timezone.utc)
            log.debug(f"Retrieved session {session_id}")
        else:
            log.warning(f"Session {session_id} not found")
        return session


def delete_session(session_id: str) -> bool:
    """ Delete a session """
    with _lock:
        if session_id in _active_sessions:
            del _active_sessions[session_id]
            log.info(f"Deleted session {session_id}")
            return True
        return False


def cleanup_inactive(max_idle_minutes: int = 60) -> int:
    """ Remove sessions inactive for longer than max_idle_minutes """
    with _lock:
        now = lambda: datetime.now(timezone.utc)
        cutoff = now() - timedelta(minutes=max_idle_minutes)
        
        to_delete = [
            sid for sid, session in _active_sessions.items()
            if session["last_accessed"] < cutoff
        ]
        
        for sid in to_delete:
            del _active_sessions[sid]
        
        if to_delete:
            log.info(f"Cleaned up {len(to_delete)} inactive sessions")
        
        return len(to_delete)


def get_active_count() -> int:
    """ Return count of active sessions """
    return len(_active_sessions)
