# ai/src/agents/legal_agent/services/conversation_service.py
import json
from typing import List

from sqlalchemy.orm import Session
from sqlalchemy import text

from ..db.models import LegalAgentHistory
from ..utils.logger import log


# Role mapping for message history
ROLE_MAP = {
    "human": "user",
    "ai": "assistant",
}


def get_conversation_messages(conversation_id: str, db: Session) -> List[dict]:
    """
    Retrieve all messages from a conversation.
    
    Returns list of dicts with role and content.
    """
    log.info(f"[CONVERSATION_SERVICE] Fetching messages for conversation: {conversation_id}")
    
    rows = (
        db.query(LegalAgentHistory)
        .filter(LegalAgentHistory.session_id == conversation_id)
        .order_by(LegalAgentHistory.id.asc())
        .all()
    )
    
    messages = []
    for row in rows:
        raw = row.message
        
        # Parse if stored as JSON string
        if isinstance(raw, str):
            raw = json.loads(raw)
        
        msg_type = raw.get("type", "human")
        data = raw.get("data", {})
        content = data.get("content", "")
        
        messages.append({
            "role": ROLE_MAP.get(msg_type, "user"),
            "content": content
        })
    
    log.info(f"[CONVERSATION_SERVICE] Retrieved {len(messages)} messages")
    return messages


def delete_conversation_messages(conversation_id: str, db: Session) -> int:
    """
    Delete all messages from a conversation's history.
    
    Returns number of deleted rows.
    """
    log.info(f"[CONVERSATION_SERVICE] Deleting messages for conversation: {conversation_id}")
    
    delete_query = text(
        "DELETE FROM legal_agent WHERE session_id = :session_id"
    )
    result = db.execute(delete_query, {"session_id": conversation_id})
    deleted_count = result.rowcount
    
    log.info(f"[CONVERSATION_SERVICE] Deleted {deleted_count} messages")
    return deleted_count
