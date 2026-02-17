# ai/src/agents/insurance_agent/services/insurance_chat_service.py
from fastapi import HTTPException, Depends
from langchain_core.messages import HumanMessage
from sqlalchemy.orm import Session

from .agent import create_insurance_agent, get_chat_history
from ..db.models import InsuranceConversation
from ai.src.data.db import get_db
from ai.src.platform_core.services.title_service import generate_conversation_title


def create_conversation(user_id: str, title: str, db: Session = Depends(get_db)) -> InsuranceConversation:
    """Create a new conversation in the database."""
    conversation = InsuranceConversation(
        user_id=user_id,
        title=generate_conversation_title(title) if title else None
    )
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    return conversation


def get_conversation(conversation_id: str, user_id: str, db: Session = Depends(get_db)) -> InsuranceConversation:
    """Get conversation with ownership check."""
    conversation: InsuranceConversation | None = db.get(InsuranceConversation, conversation_id)
    
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    if conversation.user_id != user_id:
        raise HTTPException(status_code=403, detail="Unauthorized access to conversation")
    
    return conversation


def list_conversations(user_id: str, db: Session = Depends(get_db), limit: int = 50, offset: int = 0):
    """List conversations for a user with pagination."""
    query = db.query(InsuranceConversation).filter(
        InsuranceConversation.user_id == user_id
    )

    total = query.count()
    conversations = query.order_by(
        InsuranceConversation.updated_at.desc()
    ).limit(limit).offset(offset).all()
    
    return conversations, total


def delete_conversation(conversation_id: str, user_id: str, db: Session = Depends(get_db)) -> int:
    """Delete conversation."""
    conversation = get_conversation(conversation_id, user_id, db)
    
    db.delete(conversation)
    db.commit()
    
    return 1


async def stream_agent_response(
    conversation_id: str,
    message: str,
    user_id: str,
    db: Session = None
):
    """
    Async generator that streams agent response tokens.
    """
    chat_history = get_chat_history(conversation_id)
    
    # Save user message before streaming
    chat_history.add_user_message(message)
    
    # Create streaming agent
    agent = create_insurance_agent(streaming=True)
    
    full_response = ""
    
    async for event in agent.astream_events(
        {"messages": chat_history.messages + [HumanMessage(content=message)]},
        version="v2"
    ):
        if event["event"] == "on_chat_model_stream":
            chunk = event["data"].get("chunk")
            if chunk and hasattr(chunk, "content") and chunk.content:
                full_response += chunk.content
                yield chunk.content
    
    # Save AI response
    if full_response:
        chat_history.add_ai_message(full_response)
