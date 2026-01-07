# ai/src/agents/travel_agent/services/travel_service.py
from typing import List, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import desc
from langchain_core.messages import HumanMessage
from ..db.models import TravelConversation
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
    Run agent with full conversation history.
    
    Args:
        conversation_id: Conversation ID (used as session_id for history)
        message: User message
        db: Database session
    
    Returns:
        AI response message
    """
    log.info(f"[SERVICE] Running agent for conversation: {conversation_id}")
    
    # Get chat history from database
    chat_history = get_chat_history(conversation_id)
    
    # Load previous messages and add current
    
    previous_messages = chat_history.messages
    current_user_message = HumanMessage(content=message)
    all_messages = previous_messages + [current_user_message]
    log.info(f"[SERVICE] Invoking agent with {len(all_messages)} messages")
    
    # Create fresh agent and run
    agent = create_travel_agent()
    result = agent.invoke({"messages": all_messages})
    
    # Extract AI response
    ai_message = result["messages"][-1].content if result.get("messages") else "No response"
    log.info(f"[SERVICE] Agent completed, response length: {len(ai_message)} chars")
    
    # Save to history
    chat_history.add_user_message(message)
    chat_history.add_ai_message(ai_message)
    log.info(f"[SERVICE] Saved messages to history")
    
    return ai_message


def get_session_history_messages(conversation_id: str, db: Session):
    """Retrieve raw messages from history table for API response"""
    # We could use SQLChatMessageHistory to get messages, 
    # but for API response schema we might want raw list.
    history = get_chat_history(conversation_id)
    return history.messages
