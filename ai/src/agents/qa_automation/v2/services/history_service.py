# ai/src/agents/qa_automation/v2/services/history_service.py
import json

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..api.schemas.qa_agent import HistoryResponse, Message
from ..db.models import QAChatHistoryV2
from ..utils.logger import log


# Role mapping for message types
ROLE_MAP = {
    "human": "user",
    "ai": "assistant",
    "system": "system"
}


def get_session_history_v2(session_id: str, db: Session) -> HistoryResponse:
    """ Retrieve conversation history for a v2 session from database """
    try:
        # Fetch rows from qa_chat_v2 table
        rows = (
            db.query(QAChatHistoryV2)
            .filter(QAChatHistoryV2.session_id == session_id)
            .order_by(QAChatHistoryV2.id.asc())
            .all()
        )

        if not rows:
            raise HTTPException(status_code=404, detail="No history found for this session.")

        messages = []

        for row in rows:
            raw = row.message

            # Parse if stored as JSON string
            if isinstance(raw, str):
                raw = json.loads(raw)

            msg_type = raw.get("type", "human")
            data = raw.get("data", {})
            content = data.get("content", "")

            mapped = {
                "role": ROLE_MAP.get(msg_type, "user"),
                "content": content,
            }

            messages.append(Message(**mapped))

        log.info(f"[HISTORY_SERVICE_V2] Retrieved {len(messages)} messages - session_id: {session_id}")
        
        return HistoryResponse(
            session_id=session_id,
            messages=messages
        )

    except HTTPException:
        raise
    except Exception as e:
        log.error(f"[HISTORY_SERVICE_V2] Failed to retrieve - session_id: {session_id}, error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


def delete_session_history_v2(session_id: str, db: Session) -> dict:
    """ Delete all conversation history for a v2 session """
    try:
        # Delete all messages for this session
        deleted_count = (
            db.query(QAChatHistoryV2)
            .filter(QAChatHistoryV2.session_id == session_id)
            .delete()
        )
        
        db.commit()
        
        if deleted_count == 0:
            raise HTTPException(status_code=404, detail="No history found for this session.")
        
        log.info(f"[HISTORY_SERVICE_V2] Deleted {deleted_count} messages - session_id: {session_id}")
        
        return {
            "message": "History deleted successfully",
            "session_id": session_id,
            "deleted_count": deleted_count
        }
    
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"[HISTORY_SERVICE_V2] Failed to delete - session_id: {session_id}, error: {e}")
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


def add_message_to_history_v2(session_id: str, message: dict, db: Session):
    """Store a new message for a session in the QAChatHistoryV2 table."""
    try:
        # Convert dict to JSON string
        message_json = json.dumps(message)

        entry = QAChatHistoryV2(
            session_id=session_id,
            message=message_json
        )

        db.add(entry)
        db.commit()
        db.refresh(entry)

        log.debug(f"[HISTORY_SERVICE_V2] Message added - session_id: {session_id}")
        return entry

    except Exception as e:
        db.rollback()
        log.error(f"[HISTORY_SERVICE_V2] Failed to save message - session_id: {session_id}, error: {e}")
        raise HTTPException(status_code=500, detail="Failed to save message.")
