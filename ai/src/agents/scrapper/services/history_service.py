# ai/src/agents/scrapper/services/history_service.py
import json
from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..api.schemas.chat import HistoryResponse, Message
from ..db.chat_models import TenderChatHistory
from ..utils.logger import log

# Role mapping for LangChain message types -> API formats
ROLE_MAP = {
    "human": "user",
    "ai": "assistant",
    "system": "system"
}


def get_session_history(session_id: str, db: Session) -> HistoryResponse:
    """ Retrieve conversation history for a session from database """
    try:
        # Fetch rows from the SQLChatMessageHistory table
        rows = (
            db.query(TenderChatHistory)
            .filter(TenderChatHistory.session_id == session_id)
            .order_by(TenderChatHistory.id.asc())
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

            # Include file metadata if present (future compatibility)
            additional_kwargs = data.get("additional_kwargs", {})
            if additional_kwargs.get("file"):
                mapped["file"] = additional_kwargs["file"]

            messages.append(Message(**mapped))

        log.info(f"[HISTORY_SERVICE] Retrieved {len(messages)} messages for session: {session_id}")
        
        return HistoryResponse(
            conversation_id=session_id,
            messages=messages,
            count=len(messages)
        )

    except HTTPException:
        raise
    except Exception as e:
        log.error(f"[HISTORY_SERVICE] Failed to retrieve history: {e}")
        raise HTTPException(status_code=500, detail=str(e))


def delete_session_history(session_id: str, db: Session) -> dict:
    """ Delete all conversation history for a session """
    try:
        # Delete all messages for this session
        deleted_count = (
            db.query(TenderChatHistory)
            .filter(TenderChatHistory.session_id == session_id)
            .delete()
        )
        
        db.commit()
        
        if deleted_count == 0:
            raise HTTPException(status_code=404, detail="No history found for this session.")
        
        log.info(f"[HISTORY_SERVICE] Deleted {deleted_count} messages for session: {session_id}")
        
        return {
            "message": "History deleted successfully",
            "session_id": session_id,
            "deleted_count": deleted_count
        }
    
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"[HISTORY_SERVICE] Failed to delete history: {e}")
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
