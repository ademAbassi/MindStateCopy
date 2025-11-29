# ai/src/agents/bank_chat/services/session_context.py
"""
Session context manager for storing temporary data like uploaded files.
This allows tools to access session-specific data without coupling them to the API layer.
"""

from typing import Optional, Dict, Any

# Global in-memory storage for session contexts
_SESSION_CONTEXTS: Dict[str, Dict[str, Any]] = {}


class SessionContext:
    """ Manages session-specific context data like uploaded files """

    @staticmethod
    def set_file(session_id: str, file_base64: str) -> None:
        """ Store a base64-encoded file for a session """
        if session_id not in _SESSION_CONTEXTS:
            _SESSION_CONTEXTS[session_id] = {}
        _SESSION_CONTEXTS[session_id]["file_base64"] = file_base64

    @staticmethod
    def get_file(session_id: str) -> Optional[str]:
        """ Retrieve the base64-encoded file for a session """
        if session_id not in _SESSION_CONTEXTS:
            return None
        return _SESSION_CONTEXTS[session_id].get("file_base64")

    @staticmethod
    def clear_file(session_id: str) -> None:
        """ Clear the file from session context """
        if session_id in _SESSION_CONTEXTS:
            _SESSION_CONTEXTS[session_id].pop("file_base64", None)

    @staticmethod
    def set(session_id: str, key: str, value: Any) -> None:
        """ Store arbitrary data in session context """
        if session_id not in _SESSION_CONTEXTS:
            _SESSION_CONTEXTS[session_id] = {}
        _SESSION_CONTEXTS[session_id][key] = value

    @staticmethod
    def get(session_id: str, key: str, default: Any = None) -> Any:
        """ Retrieve arbitrary data from session context """
        if session_id not in _SESSION_CONTEXTS:
            return default
        return _SESSION_CONTEXTS[session_id].get(key, default)

    @staticmethod
    def clear_session(session_id: str) -> None:
        """ Clear all context data for a session """
        _SESSION_CONTEXTS.pop(session_id, None)
