# ai/src/agents/insurance_agent/api/routes/chat_routes.py
from typing import Optional

from fastapi import APIRouter, Form, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from ...services.insurance_chat_service import (
    create_conversation, get_conversation, list_conversations,
    delete_conversation, stream_agent_response
)
from ...api.schemas.insurance_agent import ChatResponse, ConversationResponse, ConversationListResponse, HistoryResponse
from ...services.agent import get_chat_history
from ai.src.data.db import get_db


router = APIRouter(prefix="/api/insurance-agent", tags=["Insurance Agent"])


@router.post("/chat", response_model=ChatResponse)
async def start_chat(
    user_id: str = Form(...),
    message: str = Form(""),
    streaming: Optional[bool] = Form(False),
    db: Session = Depends(get_db),
):
    """Start a new conversation."""
    conversation = create_conversation(user_id=user_id, title=message, db=db)
    
    if streaming:
        return StreamingResponse(
            stream_agent_response(
                conversation_id=conversation.id,
                message=message,
                user_id=user_id,
                db=db
            ),
            media_type="text/plain",
            headers={"X-Conversation-Id": conversation.id}
        )
    
    # Non-streaming not implemented for brevity, can be added if needed
    return ChatResponse(conversation_id=conversation.id, response="Streaming only supported for now")


@router.post("/chat/{conversation_id}", response_model=ChatResponse)
async def continue_chat(
    conversation_id: str,
    user_id: str = Form(...),
    message: str = Form(""),
    streaming: Optional[bool] = Form(False),
    db: Session = Depends(get_db),
):
    """Continue an existing conversation."""
    conversation = get_conversation(conversation_id, user_id, db)
    
    if streaming:
        return StreamingResponse(
            stream_agent_response(
                conversation_id=conversation.id,
                message=message,
                user_id=user_id,
                db=db
            ),
            media_type="text/plain",
            headers={"X-Conversation-Id": conversation.id}
        )
    
    return ChatResponse(conversation_id=conversation.id, response="Streaming only supported for now")


@router.get("/conversations", response_model=ConversationListResponse)
def get_conversations(
    user_id: str = Query(...),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """List conversations for a user with pagination."""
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
    """Get all messages from a conversation."""
    get_conversation(conversation_id, user_id, db)
    chat_history = get_chat_history(conversation_id)
    
    from ...api.schemas.insurance_agent import Message
    messages = []
    for m in chat_history.messages:
        role = "user" if m.type == "human" else "assistant"
        messages.append(Message(role=role, content=m.content))
        
    return HistoryResponse(
        conversation_id=conversation_id,
        messages=messages,
        count=len(messages)
    )


@router.delete("/conversations/{conversation_id}", status_code=204)
def remove_conversation(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """Delete a conversation."""
    delete_conversation(conversation_id, user_id, db)
    return None
