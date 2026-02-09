# ai/src/agents/finance_agent2/services/history_service.py
"""
Service for managing conversation history.
"""
from typing import List, Dict, Any

from langchain_community.chat_message_histories import SQLChatMessageHistory
from langchain_core.messages import BaseMessage

from ..utils.logger import log
from ai.src.data.db import engine


def get_session_history(conversation_id: str) -> SQLChatMessageHistory:
    """
    Get the chat history for a conversation.
    
    Args:
        conversation_id: The conversation ID
        
    Returns:
        SQLChatMessageHistory instance
    """
    return SQLChatMessageHistory(
        session_id=conversation_id,
        connection=engine,
        table_name="finance_chat"
    )


def get_messages_as_dicts(conversation_id: str) -> List[Dict[str, Any]]:
    """
    Get conversation messages as a list of dictionaries.
    
    Args:
        conversation_id: The conversation ID
        
    Returns:
        List of message dictionaries
    """
    history = get_session_history(conversation_id)
    messages = history.messages
    
    return [
        {
            "role": "user" if m.type == "human" else "assistant",
            "content": m.content
        }
        for m in messages
    ]


def clear_history(conversation_id: str) -> bool:
    """
    Clear the chat history for a conversation.
    
    Args:
        conversation_id: The conversation ID
        
    Returns:
        True if successful
    """
    history = get_session_history(conversation_id)
    history.clear()
    log.info(f"[HISTORY] Cleared history for conversation: {conversation_id}")
    return True


def add_message(
    conversation_id: str,
    role: str,
    content: str
) -> None:
    """
    Add a message to the conversation history.
    
    Args:
        conversation_id: The conversation ID
        role: "user" or "assistant"
        content: The message content
    """
    history = get_session_history(conversation_id)
    
    if role == "user":
        history.add_user_message(content)
    else:
        history.add_ai_message(content)
    
    log.info(f"[HISTORY] Added {role} message to conversation: {conversation_id}")
