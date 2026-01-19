# ai/src/agents/travel_agent/services/travel_service.py
from typing import List, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import desc
from langchain_core.messages import HumanMessage, AIMessage
from ..db.models import TravelConversation
from ..services.agent import create_travel_agent, get_chat_history
from ..utils.logger import log


def create_conversation(user_id: str, title: str, db: Session) -> TravelConversation:
    """Create a new conversation entry."""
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
        raise ValueError("Conversation not found or access denied")

    return conversation


def list_conversations(
        user_id: str,
        db: Session,
        limit: int = 20,
        offset: int = 0
) -> Tuple[List[TravelConversation], int]:
    """List conversations for a user with pagination."""
    query = db.query(TravelConversation).filter(
        TravelConversation.user_id == user_id
    )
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
    Saves both user and AI messages to DB.
    """
    log.info(f"[SERVICE] Running agent for conversation: {conversation_id}")

    # Get chat history from DB
    chat_history = get_chat_history(conversation_id, db)

    # Add current user message
    user_message = HumanMessage(content=message)
    chat_history.add_message(user_message)

    # Load all previous messages for agent invocation
    all_messages = chat_history.messages
    log.info(f"[SERVICE] Invoking agent with {len(all_messages)} messages")

    # Create agent
    agent = create_travel_agent()
    result = agent.invoke({"messages": all_messages})

    # Extract AI response
    ai_msg_content = result["messages"][-1].content if result.get("messages") else "No response"

    # Save AI message to history
    ai_message = AIMessage(content=ai_msg_content)
    chat_history.add_message(ai_message)

    log.info(f"[SERVICE] Agent completed, response length: {len(ai_msg_content)} chars")
    return ai_msg_content


def get_session_history_messages(conversation_id: str, db: Session) -> List:
    """Retrieve raw messages from history table for API response"""
    chat_history = get_chat_history(conversation_id, db)
    return chat_history.messages
