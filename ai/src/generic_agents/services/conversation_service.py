# ai/src/generic_agents/services/conversation_service.py
from typing import Optional
from sqlalchemy.orm import Session
from fastapi import HTTPException

from ai.src.data.models import Conversation


def save_message(
    db: Session,
    conversation_id: Optional[str],
    agent_id: str,
    user_id: str,
    workspace_id: str,
    message: str,
    ai_reply: str,
    file_name: Optional[str] = None
) -> Conversation:
    """ Save a message to a conversation, creating one if needed """
    message_block = {
        "user_entry": message,
        "assistant_entry": ai_reply,
        "file_name": file_name,
    }
    
    if conversation_id:
        conversation = db.get(Conversation, conversation_id)
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found")
        
        conversation.messages = (conversation.messages or []) + [message_block]
    else:
        conversation = Conversation(
            user_id=user_id,
            agent_id=agent_id,
            client_id="mindstate",
            workspace_id=workspace_id,
            title=message[:60],
            messages=[message_block],
        )
        db.add(conversation)
    
    db.commit()
    db.refresh(conversation)
    
    return conversation
