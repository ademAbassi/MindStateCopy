# ai/src/agents/travel_agent/services/travel_service.py
from datetime import datetime
from typing import List, Tuple, Optional
from uuid import uuid4
from sqlalchemy.orm import Session
from sqlalchemy import desc

from ..db.models import TravelConversation, TravelChatHistory
from ..services.agent import create_travel_agent, run_agent, get_chat_history
from ..utils.logger import log

def create_conversation(user_id: str, title: str, db: Session) -> TravelConversation:
    """Create a new conversation entry."""
    # Truncate title if too long
    safe_title = title[:50] + "..." if len(title) > 50 else title
    
    conversation = TravelConversation(
        user_id=user_id,
        title=safe_title
    )
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    log.info(f"[SERVICE] Created conversation {conversation.id} for user {user_id}")
    return conversation

def get_conversation(conversation_id: str, user_id: str, db: Session) -> TravelConversation:
    """Get conversation and verify ownership."""
    conversation = db.query(TravelConversation).filter(
        TravelConversation.id == conversation_id,
        TravelConversation.user_id == user_id
    ).first()
    
    if not conversation:
        # Determine if it's 404 or 403 conceptually, but here we just raise error or return None
        # For API usage, raising exceptions is often handled by endpoints. 
        # But let's just raise a ValueError for now or similar.
        raise ValueError("Conversation not found or access denied")
        
    return conversation

def list_conversations(
    user_id: str, 
    db: Session, 
    limit: int = 20, 
    offset: int = 0
) -> Tuple[List[TravelConversation], int]:
    """List conversations for a user with pagination."""
    query = db.query(TravelConversation).filter(TravelConversation.user_id == user_id)
    total = query.count()
    
    conversations = query.order_by(
        desc(TravelConversation.updated_at)
    ).offset(offset).limit(limit).all()
    
    return conversations, total

def run_travel_agent_with_history(
    conversation_id: str,
    message: str,
    db: Session
) -> str:
    """
    Main orchestration:
    1. Update DB (last updated)
    2. Get History
    3. Run Agent
    """
    log.info(f"[SERVICE] Running agent for conversation {conversation_id}")
    
    # 1. Update conversation timestamp
    # We do a quick update on the conversation to mark activity
    db.query(TravelConversation).filter(
        TravelConversation.id == conversation_id
    ).update({"updated_at": datetime.utcnow()})
    db.commit()
    
    # 2. Get LangChain History
    history = get_chat_history(conversation_id)
    
    # 3. Add User Message
    history.add_user_message(message)
    
    # 4. Create & Run Agent
    # In a real app, we might cache the agent instance, but here we create fresh
    agent_executor = create_travel_agent()
    
    # Run with full history
    # Note: agent_executor handles history if configured, 
    # but here we pass messages manually or rely on memory.
    # Simple pattern: pass 'messages' from history
    messages = history.messages
    
    response_text = run_agent(agent_executor, messages)
    
    # 5. Add AI Message to history
    history.add_ai_message(response_text)
    
    return response_text

def get_session_history_messages(conversation_id: str, db: Session):
    """Retrieve raw messages from history table for API response"""
    # We could use SQLChatMessageHistory to get messages, 
    # but for API response schema we might want raw list.
    history = get_chat_history(conversation_id)
    return history.messages
