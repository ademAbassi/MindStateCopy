"""
In-memory session manager for legal agent chat history
"""
from typing import Dict, List, Optional
from datetime import datetime
import uuid
from langchain_core.messages import BaseMessage, HumanMessage, AIMessage


class SessionManager:
    """Manages chat sessions and history in memory"""

    def __init__(self):
        self._sessions: Dict[str, Dict] = {}

    def create_session(self, user_id: Optional[str] = None) -> str:
        """
        Create a new chat session

        Args:
            user_id: Optional user identifier

        Returns:
            session_id: Unique session identifier
        """
        session_id = str(uuid.uuid4())
        self._sessions[session_id] = {
            "session_id": session_id,
            "user_id": user_id,
            "created_at": datetime.now(),
            "last_activity": datetime.now(),
            "messages": [],
            "metadata": {}
        }
        return session_id

    def get_session(self, session_id: str) -> Optional[Dict]:
        """
        Get session data

        Args:
            session_id: Session identifier

        Returns:
            Session data or None if not found
        """
        return self._sessions.get(session_id)

    def add_message(self, session_id: str, message: BaseMessage) -> bool:
        """
        Add a message to session history

        Args:
            session_id: Session identifier
            message: LangChain message object

        Returns:
            True if successful, False if session not found
        """
        session = self._sessions.get(session_id)
        if not session:
            return False

        session["messages"].append(message)
        session["last_activity"] = datetime.now()
        return True

    def get_history(self, session_id: str) -> List[BaseMessage]:
        """
        Get chat history for a session

        Args:
            session_id: Session identifier

        Returns:
            List of messages or empty list if session not found
        """
        session = self._sessions.get(session_id)
        if not session:
            return []
        return session["messages"]

    def clear_history(self, session_id: str) -> bool:
        """
        Clear chat history for a session

        Args:
            session_id: Session identifier

        Returns:
            True if successful, False if session not found
        """
        session = self._sessions.get(session_id)
        if not session:
            return False

        session["messages"] = []
        session["last_activity"] = datetime.now()
        return True

    def delete_session(self, session_id: str) -> bool:
        """
        Delete a session

        Args:
            session_id: Session identifier

        Returns:
            True if successful, False if session not found
        """
        if session_id in self._sessions:
            del self._sessions[session_id]
            return True
        return False

    def list_sessions(self, user_id: Optional[str] = None) -> List[Dict]:
        """
        List all sessions, optionally filtered by user_id

        Args:
            user_id: Optional user identifier to filter by

        Returns:
            List of session metadata
        """
        sessions = []
        for session_id, session_data in self._sessions.items():
            if user_id is None or session_data["user_id"] == user_id:
                sessions.append({
                    "session_id": session_id,
                    "user_id": session_data["user_id"],
                    "created_at": session_data["created_at"],
                    "last_activity": session_data["last_activity"],
                    "message_count": len(session_data["messages"])
                })
        return sessions

    def update_metadata(self, session_id: str, metadata: Dict) -> bool:
        """
        Update session metadata

        Args:
            session_id: Session identifier
            metadata: Metadata dictionary to merge

        Returns:
            True if successful, False if session not found
        """
        session = self._sessions.get(session_id)
        if not session:
            return False

        session["metadata"].update(metadata)
        session["last_activity"] = datetime.now()
        return True


# Global session manager instance
session_manager = SessionManager()
