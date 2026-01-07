# ai/src/agents/travel_agent/api/routes/travel_routes.py
from fastapi import APIRouter, Depends, Form, Query, HTTPException
from sqlalchemy.orm import Session
from typing import List

from ai.src.data.db import get_db
from ..services.travel_service import (
    create_conversation, 
    get_conversation, 
    list_conversations, 
    run_travel_agent_with_history,
    get_session_history_messages
)
from ..api.schemas.travel_agent import (
    ChatResponse, 
    ConversationResponse, 
    ConversationListResponse, 
    HistoryResponse,
    Message
)
from ..utils.logger import log

router = APIRouter(prefix="/api/travel-agent", tags=["Travel Agent"])

@router.post("/chat", response_model=ChatResponse)
async def start_chat(
    user_id: str = Form(...),
    message: str = Form(...),
    db: Session = Depends(get_db),
):
    """Start a new travel conversation."""
    log.info(f"[TRAVEL_ROUTES] Starting new conversation for user: {user_id}")
    
    conversation = create_conversation(user_id=user_id, title=message, db=db)
    
    ai_reply = run_travel_agent_with_history(
        conversation_id=conversation.id,
        message=message,
        db=db
    )
    
    return ChatResponse(
        conversation_id=conversation.id,
        response=ai_reply
    )

@router.post("/chat/{conversation_id}", response_model=ChatResponse)
async def continue_chat(
    conversation_id: str,
    user_id: str = Form(...),
    message: str = Form(...),
    db: Session = Depends(get_db),
):
    """Continue an existing travel conversation."""
    log.info(f"[TRAVEL_ROUTES] Continuing conversation: {conversation_id}")
    
    # Verify existence/ownership
    try:
        get_conversation(conversation_id, user_id, db)
    except ValueError:
        raise HTTPException(status_code=404, detail="Conversation not found")
        
    ai_reply = run_travel_agent_with_history(
        conversation_id=conversation_id,
        message=message,
        db=db
    )
    
    return ChatResponse(
        conversation_id=conversation_id,
        response=ai_reply
    )

@router.get("/conversations", response_model=ConversationListResponse)
def get_conversations(
    user_id: str = Query(...),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """List conversations for a user."""
    log.info(f"[TRAVEL_ROUTES] Listing conversations for user: {user_id}")
    
    conversations, total = list_conversations(user_id, db, limit, offset)
    
    return ConversationListResponse(
        conversations=[
            ConversationResponse(
                id=conv.id,
                user_id=conv.user_id,
                title=conv.title,
                created_at=conv.created_at,
                updated_at=conv.updated_at
            )
            for conv in conversations
        ],
        total=total,
        limit=limit,
        offset=offset
    )

@router.get("/conversations/{conversation_id}/messages", response_model=HistoryResponse)
def get_conversation_messages(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """Get message history for a conversation."""
    log.info(f"[TRAVEL_ROUTES] Getting history for: {conversation_id}")
    
    try:
        get_conversation(conversation_id, user_id, db)
    except ValueError:
        raise HTTPException(status_code=404, detail="Conversation not found")
        
    messages_raw = get_session_history_messages(conversation_id, db)
    
    # Convert LangChain BaseMessages to Schema Messages
    formatted_messages = []
    for msg in messages_raw:
        role = "user" if msg.type == "human" else "assistant"
        formatted_messages.append(Message(role=role, content=msg.content))
        
    return HistoryResponse(
        conversation_id=conversation_id,
        messages=formatted_messages,
        count=len(formatted_messages)
    )
