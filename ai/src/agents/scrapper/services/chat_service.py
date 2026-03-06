# ai/src/agents/scrapper/services/chat_service.py
from fastapi import HTTPException, Depends
from langchain_core.messages import HumanMessage
from sqlalchemy.orm import Session
from sqlalchemy import text

from .chat_agent import create_tender_agent, get_chat_history
from ..db.chat_models import TenderConversation
from ..utils.logger import log

from ai.src.data.db import get_db
from ai.src.platform_core.services.title_service import generate_conversation_title


def create_conversation(user_id: str, title: str, db: Session = Depends(get_db)) -> TenderConversation:
    """Create a new conversation in the database."""
    conversation = TenderConversation(
        user_id=user_id,
        title=generate_conversation_title(title) if title else "New Conversation"
    )
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    log.info(f"[CHAT_SERVICE] Created conversation: {conversation.id}")
    return conversation


def get_conversation(conversation_id: str, user_id: str, db: Session = Depends(get_db)) -> TenderConversation:
    """Get conversation with ownership check."""
    conversation: TenderConversation | None = db.get(TenderConversation, conversation_id)
    
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    if conversation.user_id != user_id:
        raise HTTPException(status_code=403, detail="Unauthorized access to conversation")
    
    return conversation


def list_conversations(user_id: str, db: Session = Depends(get_db), limit: int = 50, offset: int = 0):
    """List conversations for a user with pagination."""
    query = db.query(TenderConversation).filter(
        TenderConversation.user_id == user_id
    )

    total = query.count()
    conversations = query.order_by(
        TenderConversation.updated_at.desc()
    ).limit(limit).offset(offset).all()
    
    return conversations, total


def delete_conversation(conversation_id: str, user_id: str, db: Session = Depends(get_db)) -> int:
    """Delete conversation and its history."""
    conversation = get_conversation(conversation_id, user_id, db)
    
    # Delete messages from history table first
    delete_messages_query = text(
        "DELETE FROM tender_chat WHERE session_id = :session_id"
    )
    db.execute(delete_messages_query, {"session_id": conversation_id})
    
    # Delete conversation record
    db.delete(conversation)
    db.commit()
    
    log.info(f"[CHAT_SERVICE] Deleted conversation: {conversation_id}")
    return 1


def run_agent_with_history(
    conversation_id: str,
    message: str,
) -> str:
    """
    Run agent with full conversation history synchronously.
    
    Args:
        conversation_id: Conversation ID (used as session_id for history)
        message: User message
    
    Returns:
        AI response message
    """
    log.info(f"[CHAT_SERVICE] Running agent for conversation: {conversation_id}")
    
    # Get chat history from database
    chat_history = get_chat_history(conversation_id)
    
    # Load previous messages and add current
    previous_messages = chat_history.messages
    current_user_message = HumanMessage(content=message)
    all_messages = previous_messages + [current_user_message]
    log.info(f"[CHAT_SERVICE] Invoking agent with {len(all_messages)} messages")
    
    # Create fresh agent and run
    agent = create_tender_agent(streaming=False)
    result = agent.invoke({"messages": all_messages})
    
    # Extract AI response
    ai_message = result["messages"][-1].content if result.get("messages") else "No response"
    log.info(f"[CHAT_SERVICE] Agent completed, response length: {len(ai_message)} chars")
    
    # Save to history
    chat_history.add_user_message(message)
    chat_history.add_ai_message(ai_message)
    log.info(f"[CHAT_SERVICE] Saved messages to history")
    
    return ai_message


async def stream_agent_response(
    conversation_id: str,
    message: str,
):
    """
    Async generator that streams agent response tokens.
    Saves user message before streaming, AI response after.
    """
    log.info(f"[CHAT_SERVICE] Streaming agent for conversation: {conversation_id}")
    
    # Get chat history from database
    chat_history = get_chat_history(conversation_id)
    
    # Load previous messages and add current
    previous_messages = chat_history.messages
    current_user_message = HumanMessage(content=message)
    all_messages = previous_messages + [current_user_message]
    
    # Save user message before streaming
    chat_history.add_user_message(message)
    
    # Create streaming agent
    agent = create_tender_agent(streaming=True)
    
    # Accumulate full response for DB save
    full_response = ""
    
    # Stream tokens using astream_events
    async for event in agent.astream_events(
        {"messages": all_messages},
        version="v2"
    ):
        if event["event"] == "on_chat_model_stream":
            chunk = event["data"].get("chunk")
            if chunk and hasattr(chunk, "content") and chunk.content:
                full_response += chunk.content
                yield chunk.content
    
    # Save AI response after streaming completes
    if full_response:
        chat_history.add_ai_message(full_response)
        log.info(f"[CHAT_SERVICE] Stream complete, saved {len(full_response)} chars")
