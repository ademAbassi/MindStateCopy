# ai/src/agents/bank_chat/api/routes/chat_routes_v2.py
from typing import Annotated, Optional

from fastapi import APIRouter, UploadFile, File, Form, Depends, Query, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BeforeValidator
from pydantic.json_schema import SkipJsonSchema
from sqlalchemy.orm import Session
from sqlalchemy import text

from ...services.agent import empty_str_to_none
from ...services.bank_chat_service import (create_conversation, get_conversation, list_conversations,
                                           delete_conversation, run_agent_with_history, stream_agent_response_wrapper)
from ...services.chat_service import build_chat_response
from ...services.history_service import get_session_history
from ...tools.docx_edit import set_tool_context, clear_tool_context
from ...tools.email_tool import set_sender_email
from ...api.schemas.bank_agent import ChatResponse, ConversationResponse, ConversationListResponse, HistoryResponse
from ...utils.logger import log

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import UserModel


def _resolve_sender_email(request: Request, user_id: str, db: Session) -> str | None:
    """Resolve the sender email: JWT claims -> DB users table."""
    # 1. Try JWT claims from Keycloak introspection middleware
    user_data = getattr(request.state, "user", None)
    if user_data and isinstance(user_data, dict):
        email = user_data.get("email")
        if email:
            log.info(f"[CHAT_ROUTES] Resolved sender email from JWT: {email}")
            return email

    # 2. Fallback: query users table
    try:
        user = db.query(UserModel).filter(UserModel.id == user_id).first()
        if user and user.email:
            log.info(f"[CHAT_ROUTES] Resolved sender email from DB: {user.email}")
            return user.email
    except Exception as e:
        log.warning(f"[CHAT_ROUTES] Failed to query user email from DB: {e}")

    # No email found — email tool will report an error
    log.warning(f"[CHAT_ROUTES] Could not resolve sender email for user: {user_id}")
    return None


router = APIRouter(prefix="/api/bank-agent/v2", tags=["Bank Agent V2"])


@router.post("/chat", response_model=ChatResponse)
async def start_chat(
    request: Request,
    user_id: str = Form(...),
    message: str = Form(""),
    file: Annotated[
        UploadFile | SkipJsonSchema[None],
        File(description="Optional DOCX document to upload"),
        BeforeValidator(empty_str_to_none),
    ] = None,
    streaming: Optional[bool] = Form(False),
    db: Session = Depends(get_db),
):
    """
    Start a new conversation.
    
    - Creates a new BankConversation in the database
    - Runs the agent with the initial message
    - Supports optional file upload
    - Streaming response when streaming=True
    """
    log.info(f"[CHAT_ROUTES] Starting new conversation for user: {user_id}, Streaming: {streaming}")
    
    # Create conversation (fallback title if message is empty)
    title = message.strip() or (file.filename if file else "New conversation")
    conversation = create_conversation(user_id=user_id, title=title, db=db)
    
    # Set tool context for DOCX editing
    # Note: For streaming, context is handled inside the wrapper
    
    try:
        # Resolve sender email for the email tool
        sender_email = _resolve_sender_email(request, user_id, db)
        set_sender_email(sender_email)

        # Read file if provided
        file_bytes = None
        filename = None
        if file:
            file_bytes = await file.read()
            filename = file.filename
        
        if streaming:
            log.info(f"[CHAT_ROUTES] Returning streaming response")
            # Context is handled inside the wrapper for streaming
            return StreamingResponse(
                stream_agent_response_wrapper(
                    conversation_id=conversation.id,
                    message=message,
                    user_id=user_id,
                    file_bytes=file_bytes,
                    filename=filename,
                    db=db
                ),
                media_type="text/plain",
                headers={"X-Conversation-Id": conversation.id}
            )
        
        # Run agent with history (non-streaming)
        set_tool_context(conversation.id, db)
        try:
            ai_reply = run_agent_with_history(
                conversation_id=conversation.id,
                message=message,
                file_bytes=file_bytes,
                filename=filename,
                db=db
            )
            
            # Build response (checks for edited file)
            return build_chat_response(
                conversation_id=conversation.id,
                assistant_message=ai_reply,
                file_received=file is not None,
                db=db
            )
        finally:
            clear_tool_context()
    except Exception as e:
        log.error(f"[CHAT_ROUTES] Error in start_chat: {e}")
        raise e


@router.post("/chat/{conversation_id}", response_model=ChatResponse)
async def continue_chat(
    conversation_id: str,
    request: Request,
    user_id: str = Form(...),
    message: str = Form(""),
    file: Annotated[
        UploadFile | SkipJsonSchema[None],
        File(description="Optional DOCX document to upload"),
        BeforeValidator(empty_str_to_none),
    ] = None,
    streaming: Optional[bool] = Form(False),
    db: Session = Depends(get_db),
):
    """
    Continue an existing conversation.
    
    - Validates conversation ownership
    - Maintains conversation history
    - Supports file upload during conversation
    - Streaming response when streaming=True
    """
    log.info(f"[CHAT_ROUTES] Continuing conversation: {conversation_id}, Streaming: {streaming}")
    
    # Verify conversation exists and user owns it
    conversation = get_conversation(conversation_id, user_id, db)
    
    try:
        # Resolve sender email for the email tool
        sender_email = _resolve_sender_email(request, user_id, db)
        set_sender_email(sender_email)

        # Read file if provided
        file_bytes = None
        filename = None
        if file:
            file_bytes = await file.read()
            filename = file.filename
        
        if streaming:
            log.info(f"[CHAT_ROUTES] Returning streaming response")
            # Context is handled inside the wrapper for streaming
            return StreamingResponse(
                stream_agent_response_wrapper(
                    conversation_id=conversation.id,
                    message=message,
                    user_id=user_id,
                    file_bytes=file_bytes,
                    filename=filename,
                    db=db
                ),
                media_type="text/plain",
                headers={"X-Conversation-Id": conversation.id}
            )
        
        # Run agent with history (non-streaming)
        set_tool_context(conversation.id, db)
        try:
            ai_reply = run_agent_with_history(
                conversation_id=conversation.id,
                message=message,
                file_bytes=file_bytes,
                filename=filename,
                db=db
            )
            
            # Build response
            return build_chat_response(
                conversation_id=conversation.id,
                assistant_message=ai_reply,
                file_received=file is not None,
                db=db
            )
        finally:
            clear_tool_context()
    except Exception as e:
        log.error(f"[CHAT_ROUTES] Error in continue_chat: {e}")
        raise e



@router.get("/chat/{conversation_id}/download")
async def download_edited_file(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """
    Download edited file for a conversation (used after streaming).
    
    - Checks if an edited file exists for the conversation
    - Returns the file as a downloadable attachment
    - Clears the file reference after download
    """
    log.info(f"[CHAT_ROUTES] Downloading edited file for conversation: {conversation_id} requested by user: {user_id}")
    
    # Verify conversation ownership
    get_conversation(conversation_id, user_id, db)
    
    # Use existing function to get and return edited file
    response = build_chat_response(
        conversation_id=conversation_id,
        assistant_message="",  # Not used when file exists
        file_received=False,
        db=db
    )
    
    # Check if we got a dict (JSON) instead of a Response object
    if isinstance(response, dict):
        log.warning(f"[CHAT_ROUTES] No file found for download in conversation {conversation_id}. Return value was dict: {response}")
        raise HTTPException(status_code=404, detail="File not found or already downloaded")
        
    return response


@router.get("/conversations", response_model=ConversationListResponse)
def get_conversations(
    user_id: str = Query(...),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """List conversations for a user with pagination."""
    log.info(f"[CHAT_ROUTES] Listing conversations for user: {user_id}")
    
    conversations, total = list_conversations(user_id, db, limit, offset)
    
    return ConversationListResponse(
        conversations=[
            ConversationResponse(
                id=conv.id,
                user_id=conv.user_id,
                title=conv.title,
                created_at=conv.created_at,
                updated_at=conv.updated_at,
                has_uploaded_file=conv.uploaded_file_path is not None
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
    log.info(f"[CHAT_ROUTES] Getting messages for conversation: {conversation_id}")
    
    # Verify ownership
    get_conversation(conversation_id, user_id, db)
    
    return get_session_history(conversation_id, db)


@router.delete("/conversations/{conversation_id}", status_code=204)
def remove_conversation(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """Delete a conversation and all associated data."""
    log.info(f"[CHAT_ROUTES] Deleting conversation: {conversation_id}")
    
    # Delete messages from history table
    delete_messages_query = text(
        "DELETE FROM bank_chat WHERE session_id = :session_id"
    )
    db.execute(delete_messages_query, {"session_id": conversation_id})
    
    # Delete conversation (also deletes MinIO files)
    delete_conversation(conversation_id, user_id, db)
    
    return None
