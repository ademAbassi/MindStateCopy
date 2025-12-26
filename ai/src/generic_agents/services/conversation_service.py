# ai/src/generic_agents/services/conversation_service.py
from typing import Optional
from sqlalchemy.orm import Session
from fastapi import HTTPException

from ai.src.generic_agents.db.models import Conversation


def save_message(
    db: Session,
    conversation_id: Optional[str],
    agent_id: str,
    user_id: str,
    workspace_id: str,
    message: str,
    ai_reply: str,
    file_info: Optional[dict] = None  # CHANGED: from file_name to file_info
) -> Conversation:
    """ Save a message to a conversation, creating one if needed """
    message_block = {
        "user_entry": message,
        "assistant_entry": ai_reply,
    }
    
    # NEW: Store full file info if present
    if file_info:
        message_block["file"] = {
            "id": file_info.get("id"),
            "filename": file_info.get("filename"),
            "content_type": file_info.get("content_type"),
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

def build_conversation_history(conversation: Conversation, system_prompt: str) -> list:
    """
    Build OpenAI messages array from conversation history.
    
    Converts stored messages to OpenAI format:
    [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": "first message"},
        {"role": "assistant", "content": "first response"},
        {"role": "user", "content": "second message"},
        ...
    ]
    """
    messages = [{"role": "system", "content": system_prompt}]
    
    # Add conversation history
    if conversation and conversation.messages:
        for msg_block in conversation.messages:
            # Add user message
            if msg_block.get("user_entry"):
                messages.append({
                    "role": "user",
                    "content": msg_block["user_entry"]
                })
            
            # Add assistant response
            if msg_block.get("assistant_entry"):
                messages.append({
                    "role": "assistant", 
                    "content": msg_block["assistant_entry"]
                })
    
    return messages
