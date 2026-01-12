# ai/src/agents/legal_agent/api/routes/legal_agent_v2.py
from fastapi import APIRouter, HTTPException, Depends, Query
from fastapi.responses import RedirectResponse, StreamingResponse
from sqlalchemy.orm import Session

from ..schemas.legal_agent import (ChatRequestV2, ChatResponseV2, ConversationResponse, ConversationListResponse,
                                   MessageV2, HistoryResponseV2)

from ...services.chat_service import (create_conversation, get_conversation, list_conversations,
                                      delete_conversation, run_agent_with_history, stream_agent_response)

from ...services.conversation_service import get_conversation_messages, delete_conversation_messages
from ...utils.logger import log

from ai.src.clients.object.minio_storage import get_presigned_url, object_exists, MINIO_BUCKET
from ai.src.data.db import get_db


router = APIRouter(prefix="/api/legal-agent/v2", tags=["Legal Agent V2"])


@router.post("/chat", response_model=ChatResponseV2)
async def start_chat(request: ChatRequestV2, db: Session = Depends(get_db)):
    """
    Start a new conversation.
    
    - Creates a new LegalConversation in the database
    - Runs the agent with the initial message
    - Streaming response when streaming=True
    """
    log.info(f"[LEGAL_ROUTES_V2] Starting new conversation for user: {request.user_id}, Streaming: {request.streaming}")
    
    # Create conversation
    conversation = create_conversation(
        user_id=request.user_id,
        title=request.message,
        db=db
    )
    
    if request.streaming:
        log.info(f"[LEGAL_ROUTES_V2] Returning streaming response")
        return StreamingResponse(
            stream_agent_response(
                conversation_id=conversation.id,
                message=request.message,
                db=db
            ),
            media_type="text/plain",
            headers={"X-Conversation-Id": conversation.id}
        )
    
    # Run agent with history (non-streaming)
    result = await run_agent_with_history(
        conversation_id=conversation.id,
        message=request.message,
        db=db
    )
    
    if "error" in result:
        raise HTTPException(status_code=500, detail=result["error"])
    
    return ChatResponseV2(
        conversation_id=conversation.id,
        response=result["response"],
        stage=result["stage"],
        filename=result.get("filename")
    )


@router.post("/chat/{conversation_id}", response_model=ChatResponseV2)
async def continue_chat(
    conversation_id: str,
    request: ChatRequestV2,
    db: Session = Depends(get_db)
):
    """
    Continue an existing conversation.
    
    - Validates conversation ownership
    - Maintains conversation history and workflow state
    - Streaming response when streaming=True
    """
    log.info(f"[LEGAL_ROUTES_V2] Continuing conversation: {conversation_id}, Streaming: {request.streaming}")
    
    # Verify conversation exists and user owns it
    get_conversation(conversation_id, request.user_id, db)
    
    if request.streaming:
        log.info(f"[LEGAL_ROUTES_V2] Returning streaming response")
        return StreamingResponse(
            stream_agent_response(
                conversation_id=conversation_id,
                message=request.message,
                db=db
            ),
            media_type="text/plain",
            headers={"X-Conversation-Id": conversation_id}
        )
    
    # Run agent with history (non-streaming)
    result = await run_agent_with_history(
        conversation_id=conversation_id,
        message=request.message,
        db=db
    )
    
    if "error" in result:
        raise HTTPException(status_code=500, detail=result["error"])
    
    return ChatResponseV2(
        conversation_id=conversation_id,
        response=result["response"],
        stage=result["stage"],
        filename=result.get("filename")
    )


@router.get("/conversations", response_model=ConversationListResponse)
def get_conversations(
    user_id: str = Query(...),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """List conversations for a user with pagination."""
    log.info(f"[LEGAL_ROUTES_V2] Listing conversations for user: {user_id}")
    
    conversations, total = list_conversations(user_id, db, limit, offset)
    
    return ConversationListResponse(
        conversations=[
            ConversationResponse(
                id=conv.id,
                user_id=conv.user_id,
                title=conv.title,
                stage=conv.stage,
                created_at=conv.created_at,
                updated_at=conv.updated_at
            )
            for conv in conversations
        ],
        total=total,
        limit=limit,
        offset=offset
    )


@router.get("/conversations/{conversation_id}/messages", response_model=HistoryResponseV2)
def get_messages(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """Get all messages from a conversation."""
    log.info(f"[LEGAL_ROUTES_V2] Getting messages for conversation: {conversation_id}")
    
    # Verify ownership
    get_conversation(conversation_id, user_id, db)
    
    # Get messages from service
    messages = get_conversation_messages(conversation_id, db)
    
    return HistoryResponseV2(
        conversation_id=conversation_id,
        messages=[MessageV2(**msg) for msg in messages]
    )


@router.delete("/conversations/{conversation_id}", status_code=204)
def remove_conversation(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """Delete a conversation and all associated data."""
    log.info(f"[LEGAL_ROUTES_V2] Deleting conversation: {conversation_id}")
    
    # Delete messages from history table
    delete_conversation_messages(conversation_id, db)
    
    # Delete conversation record
    delete_conversation(conversation_id, user_id, db)
    
    return None


@router.get("/download/{filename}")
async def download_document(filename: str):
    """
    Download a generated legal document from MinIO.
    Returns a redirect to a presigned download URL.
    """

    try:
        # Object path in MinIO
        object_name = f"legal-agent/generated-docs/{filename}"

        # Check if file exists in MinIO
        if not object_exists(object_name, MINIO_BUCKET):
            log.warning(f"[DOWNLOAD] File not found in MinIO: {object_name}")
            raise HTTPException(status_code=404, detail="File not found")

        # Generate presigned URL (valid for 1 hour)
        download_url = get_presigned_url(
            object_name=object_name,
            expires=3600,
            bucket_name=MINIO_BUCKET
        )

        log.info(f"[DOWNLOAD] Generated presigned URL for: {filename}")

        # Redirect to presigned URL
        return RedirectResponse(url=download_url)

    except Exception as e:
        log.exception(f"[DOWNLOAD] Failed to generate download URL: {e}")
        raise HTTPException(status_code=500, detail=str(e))
