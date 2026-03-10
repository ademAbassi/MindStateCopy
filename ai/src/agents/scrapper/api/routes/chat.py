# ai/src/agents/scrapper/api/routes/chat.py
from typing import Optional
from fastapi import APIRouter, Form, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from ...services.chat_service import (
    create_conversation, get_conversation, list_conversations,
    delete_conversation, run_agent_with_history, stream_agent_response
)
from ...services.history_service import get_session_history
from ..schemas.chat import ChatResponse, ConversationResponse, ConversationListResponse, HistoryResponse
from ...utils.logger import log

from ai.src.data.db import get_db


router = APIRouter(prefix="/api/scrapper", tags=["Scrapper Chat Agent"])


@router.post("/chat", response_model=ChatResponse)
async def start_chat(
    user_id: str = Form(...),
    message: str = Form(...),
    streaming: Optional[bool] = Form(False),
    db: Session = Depends(get_db),
):
    """Start a new chat conversation."""
    log.info(f"[CHAT_ROUTES] Starting new conversation for user: {user_id}, Streaming: {streaming}")
    
    # 1. Create conversation with auto-generated title
    conversation = create_conversation(user_id=user_id, title=message, db=db)
    
    try:
        # 2. Handle streaming response
        if streaming:
            return StreamingResponse(
                stream_agent_response(
                    conversation_id=conversation.id,
                    message=message
                ),
                media_type="text/plain",
                headers={"X-Conversation-Id": conversation.id}
            )
            
        # 3. Handle synchronous response
        ai_reply = run_agent_with_history(
            conversation_id=conversation.id,
            message=message,
        )
        return ChatResponse(conversation_id=conversation.id, response=ai_reply)

    except Exception as e:
        log.error(f"[CHAT_ROUTES] Error in start_chat: {e}")
        raise e


@router.post("/chat/{conversation_id}", response_model=ChatResponse)
async def continue_chat(
    conversation_id: str,
    user_id: str = Form(...),
    message: str = Form(...),
    streaming: Optional[bool] = Form(False),
    db: Session = Depends(get_db),
):
    """Continue an existing conversation."""
    log.info(f"[CHAT_ROUTES] Continuing conversation: {conversation_id}, Streaming: {streaming}")
    
    # Verify ownership
    conversation = get_conversation(conversation_id, user_id, db)
    
    try:
        if streaming:
            return StreamingResponse(
                stream_agent_response(
                    conversation_id=conversation.id,
                    message=message
                ),
                media_type="text/plain",
                headers={"X-Conversation-Id": conversation.id}
            )
            
        ai_reply = run_agent_with_history(
            conversation_id=conversation.id,
            message=message,
        )
        return ChatResponse(conversation_id=conversation.id, response=ai_reply)

    except Exception as e:
        log.error(f"[CHAT_ROUTES] Error in continue_chat: {e}")
        raise e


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
    # Verify ownership
    get_conversation(conversation_id, user_id, db)
    return get_session_history(conversation_id, db)


@router.delete("/conversations/{conversation_id}", status_code=204)
def remove_conversation(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """Delete a conversation and all associated history messages."""
    delete_conversation(conversation_id, user_id, db)
    return None
