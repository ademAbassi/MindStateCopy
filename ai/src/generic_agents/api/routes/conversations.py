# ai/src/generic_agents/api/routes/conversations.py
from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from fastapi.responses import HTMLResponse, Response
from sqlalchemy.orm import Session
from sqlalchemy import func, or_, text

from ai.src.data.db import get_db
from ai.src.generic_agents.db.models import Conversation, ConversationAsset, ConversationFeedback, GenericAgentHistory, MessageComment
from ai.src.platform_core.db.models import Client, UserModel, Workspace
from ai.src.generic_agents.services.agent import get_chat_history
from ai.src.generic_agents.services import file_service
from ai.src.generic_agents.services.report_service import generate_discussion_report_pdf
from ai.src.generic_agents.utils.logger import log
from ai.src.platform_core.services.title_service import (
    generate_conversation_title,
    should_regenerate_conversation_title,
)

router = APIRouter(prefix="/conversations", tags=["Conversations"])


class ConversationFeedbackIn(BaseModel):
    user_id: str
    feedback: str = Field(pattern="^(like|dislike)$")
    message_index: int | None = None
    user_prompt: str | None = None
    assistant_response: str | None = None


class MessageCommentIn(BaseModel):
    user_id: str
    message_index: int = Field(ge=0)
    body: str = Field(min_length=1, max_length=4000)
    author_name: str | None = None


def _check_conversation_access(conversation: Conversation, user_id: str) -> bool:
    """Return True if user can read the conversation (owner or shared)."""
    if conversation.user_id == user_id:
        return True
    return bool(conversation.is_shared)


def _require_admin(request: Request):
    parsed = getattr(request.state, "user", None) or {}
    roles = parsed.get("realm_access", {}).get("roles", [])
    if "admin" not in roles and "super_admin" not in roles:
        raise HTTPException(403, "Admin only")
    return parsed


def _clip(value: str | None, limit: int = 12000) -> str | None:
    if not value:
        return value
    return value[:limit]


@router.get("/{conversation_id}/messages")
def get_conversation_messages(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db)
):
    """
    Get all messages from a conversation using SQLChatMessageHistory.
    Returns messages from the generic_agent_history table.

    Access rules:
    - Owner (user_id matches): full access.
    - Non-owner + is_shared=True: read-only access.
    - Non-owner + is_shared=False: 403.
    """
    try:
        log.info(f"[CONVERSATIONS] User {user_id} requesting messages for conversation: {conversation_id}")
        
        # 1. Get conversation
        conversation = db.get(Conversation, conversation_id)
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found")
        
        # 2. Access control
        is_owner = conversation.user_id == user_id
        if not is_owner:
            if not conversation.is_shared:
                log.info(f"[CONVERSATIONS] Access denied for user {user_id} to private conversation: {conversation_id}")
                raise HTTPException(status_code=403, detail="Unauthorized access to conversation")
            log.info(f"[CONVERSATIONS] Shared read-only access granted to user {user_id} for conversation: {conversation_id}")
        else:
            log.info(f"[CONVERSATIONS] Owner access granted to user {user_id} for conversation: {conversation_id}")
        read_only = not is_owner
        
        # 3. Get messages from SQLChatMessageHistory
        chat_history = get_chat_history(conversation_id)
        messages = chat_history.messages
        
        # 4. Format messages for response (exclude system + hidden context messages)
        formatted_messages = []
        for msg in messages:
            # Skip system messages - they're for agent context only, not for display
            if msg.type == "system":
                continue

            # Skip hidden messages (e.g. file-context HumanMessage that we
            # inject for non-OpenAI providers — it carries the extracted PDF
            # text, the user shouldn't see that in the visible thread).
            extra = getattr(msg, "additional_kwargs", {}) or {}
            if extra.get("hidden") or extra.get("file_context"):
                # If it has a filename, surface it as a "file attached" marker
                # on the next visible user message rather than dropping silently.
                # For now we just drop — the SPA already shows the upload chip
                # at send time, so the user visibly attached something.
                continue

            # Build message object
            msg_obj = {
                "role": msg.type,  # "human" or "ai"
                "content": msg.content,
            }

            # Add file metadata if present (backward compatible)
            if extra.get("file"):
                msg_obj["file"] = extra["file"]

            formatted_messages.append(msg_obj)
        
        log.info(f"[CONVERSATIONS] Retrieved {len(formatted_messages)} messages (read_only={read_only})")
        
        return {
            "conversation_id": conversation_id,
            "messages": formatted_messages,
            "count": len(formatted_messages),
            "agent_id": conversation.agent_id,
            "title": conversation.title,
            "enable_workspace_files": conversation.enable_workspace_files,
            "enable_github_mcp": conversation.enable_github_mcp,
            "enable_outlook_mcp": conversation.enable_outlook_mcp,
            "enable_teams_mcp": conversation.enable_teams_mcp,
            "enable_sharepoint_mcp": conversation.enable_sharepoint_mcp,
            "github_repo_url": conversation.github_repo_url,
            "is_shared": conversation.is_shared,
            "read_only": read_only,
        }
        
    except HTTPException:
        raise
    except Exception as e:
        log.info(f"[CONVERSATIONS] Failed to get messages: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to retrieve messages: {str(e)}")


@router.post("/{conversation_id}/feedback")
def upsert_conversation_feedback(
    conversation_id: str,
    payload: ConversationFeedbackIn,
    db: Session = Depends(get_db),
):
    """Create or update the user's feedback for one visible assistant answer."""
    conversation = db.get(Conversation, conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if conversation.user_id != payload.user_id:
        raise HTTPException(status_code=403, detail="Unauthorized feedback")

    row = (
        db.query(ConversationFeedback)
        .filter(
            ConversationFeedback.conversation_id == conversation_id,
            ConversationFeedback.user_id == payload.user_id,
            ConversationFeedback.message_index == payload.message_index,
        )
        .first()
    )

    if row:
        row.feedback = payload.feedback
        row.user_prompt = _clip(payload.user_prompt)
        row.assistant_response = _clip(payload.assistant_response)
    else:
        row = ConversationFeedback(
            conversation_id=conversation_id,
            user_id=payload.user_id,
            client_id=conversation.client_id,
            workspace_id=conversation.workspace_id,
            agent_id=conversation.agent_id,
            feedback=payload.feedback,
            message_index=payload.message_index,
            user_prompt=_clip(payload.user_prompt),
            assistant_response=_clip(payload.assistant_response),
        )
        db.add(row)

    db.commit()
    db.refresh(row)
    return {"id": row.id, "feedback": row.feedback}


@router.delete("/{conversation_id}/feedback")
def delete_conversation_feedback(
    conversation_id: str,
    user_id: str = Query(...),
    message_index: int | None = Query(None),
    db: Session = Depends(get_db),
):
    conversation = db.get(Conversation, conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if conversation.user_id != user_id:
        raise HTTPException(status_code=403, detail="Unauthorized feedback")

    query = db.query(ConversationFeedback).filter(
        ConversationFeedback.conversation_id == conversation_id,
        ConversationFeedback.user_id == user_id,
    )
    if message_index is not None:
        query = query.filter(ConversationFeedback.message_index == message_index)
    deleted = query.delete(synchronize_session=False)
    db.commit()
    return {"deleted": deleted}


@router.delete("/{conversation_id}/messages", status_code=204)
def truncate_conversation_messages(
    conversation_id: str,
    from_index: int = Query(..., ge=0, description="Visible message index (inclusive). All messages at this index and after are deleted."),
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """
    Truncate the conversation history starting at a given visible index.
    Used by the 'edit user message + re-prompt' flow: the client first
    truncates the tail of the history, then re-sends the edited prompt.

    Only the conversation owner may call this.
    """
    conversation = db.get(Conversation, conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if conversation.user_id != user_id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    # Load messages in row order so we can map visible-index -> row id.
    chat_history = get_chat_history(conversation_id)
    raw_messages = chat_history.messages  # ordered by row id ASC

    def _is_hidden(msg) -> bool:
        if getattr(msg, "type", None) == "system":
            return True
        extra = getattr(msg, "additional_kwargs", {}) or {}
        return bool(extra.get("hidden") or extra.get("file_context"))

    # Find the position (in the raw list) of the Nth visible message.
    visible_count = -1
    target_raw_pos: int | None = None
    for raw_pos, msg in enumerate(raw_messages):
        if _is_hidden(msg):
            continue
        visible_count += 1
        if visible_count == from_index:
            target_raw_pos = raw_pos
            break

    if target_raw_pos is None:
        # Index points past the end — nothing to delete.
        return Response(status_code=204)

    # Walk backwards over any consecutive hidden rows attached to this message
    # (e.g. injected PDF/file context). They belong to the same turn.
    cut_pos = target_raw_pos
    while cut_pos > 0 and _is_hidden(raw_messages[cut_pos - 1]):
        cut_pos -= 1

    # Translate row position -> physical row id. We rely on the same ordering
    # that get_chat_history returns (id ASC). Fetch ids directly.
    id_rows = db.execute(
        text("SELECT id FROM generic_agent_history WHERE session_id = :sid ORDER BY id ASC"),
        {"sid": conversation_id},
    ).fetchall()
    if cut_pos >= len(id_rows):
        return Response(status_code=204)
    cutoff_id = id_rows[cut_pos][0]

    deleted = db.execute(
        text("DELETE FROM generic_agent_history WHERE session_id = :sid AND id >= :cid"),
        {"sid": conversation_id, "cid": cutoff_id},
    ).rowcount

    # Cascade: also clear comments attached to truncated messages.
    db.query(MessageComment).filter(
        MessageComment.conversation_id == conversation_id,
        MessageComment.message_index >= from_index,
    ).delete(synchronize_session=False)

    db.commit()
    log.info(f"[CONVERSATIONS] Truncated conv {conversation_id} from visible_idx={from_index} ({deleted} rows deleted)")
    return Response(status_code=204)


@router.get("/{conversation_id}/comments")
def list_message_comments(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """List all comments for a conversation. Access: owner or anyone if shared."""
    conversation = db.get(Conversation, conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if not _check_conversation_access(conversation, user_id):
        raise HTTPException(status_code=403, detail="Unauthorized")

    rows = (
        db.query(MessageComment)
        .filter(MessageComment.conversation_id == conversation_id)
        .order_by(MessageComment.message_index.asc(), MessageComment.created_at.asc())
        .all()
    )
    return [
        {
            "id": r.id,
            "message_index": r.message_index,
            "user_id": r.user_id,
            "author_name": r.author_name,
            "body": r.body,
            "created_at": r.created_at.isoformat() if r.created_at else None,
            "is_own": r.user_id == user_id,
        }
        for r in rows
    ]


@router.post("/{conversation_id}/comments", status_code=201)
def create_message_comment(
    conversation_id: str,
    payload: MessageCommentIn,
    db: Session = Depends(get_db),
):
    """Add a comment to a specific message. Access: owner or anyone if shared."""
    conversation = db.get(Conversation, conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if not _check_conversation_access(conversation, payload.user_id):
        raise HTTPException(status_code=403, detail="Unauthorized")

    row = MessageComment(
        conversation_id=conversation_id,
        message_index=payload.message_index,
        user_id=payload.user_id,
        author_name=payload.author_name,
        body=payload.body.strip(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "message_index": row.message_index,
        "user_id": row.user_id,
        "author_name": row.author_name,
        "body": row.body,
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "is_own": True,
    }


@router.delete("/{conversation_id}/comments/{comment_id}", status_code=204)
def delete_message_comment(
    conversation_id: str,
    comment_id: int,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """Delete a comment. Only the comment author or the conversation owner can delete."""
    conversation = db.get(Conversation, conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")

    row = db.get(MessageComment, comment_id)
    if not row or row.conversation_id != conversation_id:
        raise HTTPException(status_code=404, detail="Comment not found")

    is_author = row.user_id == user_id
    is_conv_owner = conversation.user_id == user_id
    if not (is_author or is_conv_owner):
        raise HTTPException(status_code=403, detail="Unauthorized")

    db.delete(row)
    db.commit()
    return Response(status_code=204)


@router.get("/feedback/admin")
def list_conversation_feedback(
    request: Request,
    db: Session = Depends(get_db),
    feedback: str | None = Query(None, pattern="^(like|dislike)$"),
    client_id: str | None = Query(None),
    user_id: str | None = Query(None),
    search: str | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
):
    _require_admin(request)

    query = (
        db.query(ConversationFeedback, UserModel, Client, Workspace)
        .outerjoin(UserModel, UserModel.id == ConversationFeedback.user_id)
        .outerjoin(Client, Client.id == ConversationFeedback.client_id)
        .outerjoin(Workspace, Workspace.id == ConversationFeedback.workspace_id)
    )

    if feedback:
        query = query.filter(ConversationFeedback.feedback == feedback)
    if client_id:
        query = query.filter(ConversationFeedback.client_id == client_id)
    if user_id:
        query = query.filter(ConversationFeedback.user_id == user_id)
    if search:
        like = f"%{search}%"
        query = query.filter(
            or_(
                ConversationFeedback.user_prompt.ilike(like),
                ConversationFeedback.assistant_response.ilike(like),
            )
        )

    total = query.with_entities(func.count(ConversationFeedback.id)).scalar() or 0
    rows = (
        query.order_by(ConversationFeedback.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    likes = db.query(func.count(ConversationFeedback.id)).filter(ConversationFeedback.feedback == "like").scalar() or 0
    dislikes = db.query(func.count(ConversationFeedback.id)).filter(ConversationFeedback.feedback == "dislike").scalar() or 0

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "stats": {"likes": likes, "dislikes": dislikes, "total": likes + dislikes},
        "items": [
            {
                "id": item.id,
                "created_at": item.created_at.isoformat() if item.created_at else None,
                "updated_at": item.updated_at.isoformat() if item.updated_at else None,
                "conversation_id": item.conversation_id,
                "user_id": item.user_id,
                "user_name": " ".join(filter(None, [user.first_name if user else None, user.last_name if user else None])) or None,
                "user_email": user.email if user else None,
                "client_id": item.client_id,
                "client_name": (client.display_name or client.name) if client else None,
                "workspace_id": item.workspace_id,
                "workspace_name": workspace.name if workspace else None,
                "agent_id": item.agent_id,
                "feedback": item.feedback,
                "message_index": item.message_index,
                "user_prompt": item.user_prompt,
                "assistant_response": item.assistant_response,
            }
            for item, user, client, workspace in rows
        ],
    }


@router.delete("/{conversation_id}", status_code=204)
def delete_conversation(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db)
):
    """
    Delete a conversation and all its messages.
    
    Removes:
    - OpenAI files (from conversation.openai_file_ids)
    - OpenAI vector store (conversation.vector_store_id)
    - All messages from generic_agent_history table
    - Conversation record
    """
    try:
        log.info(f"[CONVERSATIONS] Deleting conversation: {conversation_id}")
        
        # 1. Get conversation to verify ownership
        conversation = db.get(Conversation, conversation_id)
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found")
        
        # 2. Verify ownership
        if conversation.user_id != user_id:
            raise HTTPException(status_code=403, detail="Unauthorized access to conversation")
        
        # 3. Cleanup OpenAI resources (best-effort, don't block delete on failure)
        try:
            # Delete OpenAI files
            for file_id in (conversation.openai_file_ids or []):
                try:
                    file_service.delete_file(file_id)
                    log.info(f"[CONVERSATIONS] Deleted OpenAI file: {file_id}")
                except Exception as e:
                    log.info(f"[CONVERSATIONS] Failed to delete OpenAI file {file_id}: {e}")
            
            # Delete vector store
            if conversation.vector_store_id:
                try:
                    file_service.delete_vector_store(conversation.vector_store_id)
                    log.info(f"[CONVERSATIONS] Deleted vector store: {conversation.vector_store_id}")
                except Exception as e:
                    log.info(f"[CONVERSATIONS] Failed to delete vector store: {e}")
        except Exception as e:
            log.info(f"[CONVERSATIONS] OpenAI cleanup failed: {e}")
        
        # 4. Delete messages from generic_agent_history
        # SQLChatMessageHistory doesn't have a delete method, so we use raw SQL
        delete_messages_query = text(
            "DELETE FROM generic_agent_history WHERE session_id = :session_id"
        )
        result = db.execute(delete_messages_query, {"session_id": conversation_id})
        messages_deleted = result.rowcount
        log.info(f"[CONVERSATIONS] Deleted {messages_deleted} messages from history")
        
        # 5. Delete conversation record
        db.delete(conversation)
        db.commit()
        
        log.info(f"[CONVERSATIONS] Conversation deleted successfully")
        return
        
    except HTTPException:
        raise
    except Exception as e:
        log.info(f"[CONVERSATIONS] Failed to delete conversation: {str(e)}")
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to delete conversation: {str(e)}")


@router.get("/")
def list_conversations(
    user_id: str = Query(...),
    workspace_id: str = Query(None),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db)
):
    """
    List conversations for a user.
   
    Optional filtering by workspace.
    Supports pagination.
    """
    try:
        log.info(f"[CONVERSATIONS] Listing conversations for user: {user_id}")
       
        # Build query
        query = db.query(Conversation).filter(Conversation.user_id == user_id)
       
        if workspace_id:
            query = query.filter(Conversation.workspace_id == workspace_id)
       
        # Get total count
        total = query.count()
       
        # Get paginated results
        conversations = query.order_by(
            Conversation.updated_at.desc()
        ).limit(limit).offset(offset).all()
       
        # Format response
        formatted_conversations = []
        titles_updated = False
        for conv in conversations:
            # Get chat history to fetch the last message
            chat_history = get_chat_history(conv.id)
            messages = chat_history.messages
            last = None
            first_user_message = None
            
            # Get last non-system message for preview (skip system messages)
            non_system_msgs = [m for m in messages if m.type != "system"]
            if non_system_msgs:
                for msg in non_system_msgs:
                    if msg.type == "human" and msg.content:
                        first_user_message = msg.content
                        break
                last_msg = non_system_msgs[-1]
                last = {
                    "role": last_msg.type,
                    "content": last_msg.content,
                }

            if should_regenerate_conversation_title(conv.title, first_user_message):
                new_title = generate_conversation_title(first_user_message or "", allow_llm=False)
                if new_title and new_title != conv.title:
                    conv.title = new_title
                    db.add(conv)
                    titles_updated = True

            formatted_conversations.append({
                "id": conv.id,
                "title": conv.title,
                "agent_id": conv.agent_id,
                "workspace_id": conv.workspace_id,
                "enable_workspace_files": conv.enable_workspace_files,
                "enable_github_mcp": conv.enable_github_mcp,
                "enable_outlook_mcp": conv.enable_outlook_mcp,
                "enable_teams_mcp": conv.enable_teams_mcp,
                "enable_sharepoint_mcp": conv.enable_sharepoint_mcp,
                "github_repo_url": conv.github_repo_url,
                "created_at": conv.created_at.isoformat() if conv.created_at else None,
                "updated_at": conv.updated_at.isoformat() if conv.updated_at else None,
                "last": last["content"] if last else None,
            })

        if titles_updated:
            db.commit()
       
        log.info(f"[CONVERSATIONS] Retrieved {len(formatted_conversations)} conversations")
       
        return {
            "conversations": formatted_conversations,
            "total": total,
            "limit": limit,
            "offset": offset,
        }
       
    except Exception as e:
        log.info(f"[CONVERSATIONS] Failed to list conversations: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to list conversations: {str(e)}")


@router.put("/{conversation_id}/settings")
async def update_conversation_settings(
    conversation_id: str,
    user_id: str = Query(...),
    enable_github_mcp: bool = Query(None),
    enable_outlook_mcp: bool = Query(None),
    enable_teams_mcp: bool = Query(None),
    enable_sharepoint_mcp: bool = Query(None),
    github_repo_url: str = Query(None),
    db: Session = Depends(get_db),
):
    """
    Update MCP settings for a conversation.

    Features:
    - Update any combination of MCP flags
    - Requires conversation ownership
    - Returns updated conversation object
    """
    try:
        log.info(f"[CONVERSATIONS] Updating conversation settings: {conversation_id}")

        # 1. Get existing conversation
        conversation = db.get(Conversation, conversation_id)
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found")

        # 2. Verify ownership
        if conversation.user_id != user_id:
            raise HTTPException(status_code=403, detail="Unauthorized access to conversation")

        # 3. Update only provided settings
        if enable_github_mcp is not None:
            conversation.enable_github_mcp = enable_github_mcp
        if enable_outlook_mcp is not None:
            conversation.enable_outlook_mcp = enable_outlook_mcp
        if enable_teams_mcp is not None:
            conversation.enable_teams_mcp = enable_teams_mcp
        if enable_sharepoint_mcp is not None:
            conversation.enable_sharepoint_mcp = enable_sharepoint_mcp
        if github_repo_url is not None:
            conversation.github_repo_url = github_repo_url

        db.commit()
        db.refresh(conversation)
        log.info(f"[CONVERSATIONS] Updated conversation settings: {conversation_id}")

        return {
            "conversation_id": conversation.id,
            "enable_github_mcp": conversation.enable_github_mcp,
            "enable_outlook_mcp": conversation.enable_outlook_mcp,
            "enable_teams_mcp": conversation.enable_teams_mcp,
            "enable_sharepoint_mcp": conversation.enable_sharepoint_mcp,
            "github_repo_url": conversation.github_repo_url,
        }

    except HTTPException:
        raise
    except Exception as e:
        log.error(f"[CONVERSATIONS] Failed to update conversation settings: {str(e)}")
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Settings update failed: {str(e)}")


@router.put("/{conversation_id}/share")
def share_conversation(
    conversation_id: str,
    user_id: str = Query(...),
    is_shared: bool = Query(...),
    db: Session = Depends(get_db)
):
    """
    Toggle sharing for a conversation.
    Only the owner can share/unshare.
    When is_shared=True, any authenticated user with the conversation ID can view and fork it.
    """
    try:
        log.info(f"[CONVERSATIONS] User {user_id} toggling share status for conversation: {conversation_id} -> is_shared={is_shared}")

        conversation = db.get(Conversation, conversation_id)
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found")

        if conversation.user_id != user_id:
            raise HTTPException(status_code=403, detail="Only the owner can share this conversation")

        conversation.is_shared = is_shared
        db.commit()
        db.refresh(conversation)

        log.info(f"[CONVERSATIONS] Conversation share status updated: {conversation_id} is_shared={is_shared}")
        return {
            "conversation_id": conversation.id,
            "is_shared": conversation.is_shared,
        }

    except HTTPException:
        raise
    except Exception as e:
        log.error(f"[CONVERSATIONS] Failed to update share status: {str(e)}")
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Share update failed: {str(e)}")


@router.post("/{conversation_id}/fork")
def fork_conversation(
    conversation_id: str,
    user_id: str = Query(...),
    workspace_id: str = Query(None),
    db: Session = Depends(get_db)
):
    """
    Fork a shared conversation into the caller's own workspace.

    - Source conversation must have is_shared=True.
    - Copies all chat messages (generic_agent_history rows) to a new session.
    - The forked conversation starts with no files (vector_store_id=None).
    - Returns the new conversation_id.
    """
    try:
        log.info(f"[CONVERSATIONS] User {user_id} forking conversation: {conversation_id}")

        # 1. Fetch source conversation
        source = db.get(Conversation, conversation_id)
        if not source:
            raise HTTPException(status_code=404, detail="Conversation not found")

        # 2. Only shared conversations can be forked
        if not source.is_shared:
            raise HTTPException(status_code=403, detail="This conversation is not shared and cannot be forked")

        # 3. Generate a new conversation ID
        new_conv_id = str(uuid4())

        # 4. Create the forked Conversation record
        forked_conv = Conversation(
            id=new_conv_id,
            user_id=user_id,
            client_id=source.client_id,
            workspace_id=workspace_id or source.workspace_id,
            agent_id=source.agent_id,
            title=f"{source.title or 'Conversation'} (fork)" if source.title else "Forked Conversation",
            # Files are NOT carried over — start fresh
            vector_store_id=None,
            openai_file_ids=[],
            # MCP settings copied from source
            enable_workspace_files=source.enable_workspace_files,
            enable_github_mcp=source.enable_github_mcp,
            enable_outlook_mcp=source.enable_outlook_mcp,
            enable_teams_mcp=source.enable_teams_mcp,
            enable_sharepoint_mcp=source.enable_sharepoint_mcp,
            github_repo_url=source.github_repo_url,
            # Not shared by default
            is_shared=False,
        )
        db.add(forked_conv)
        db.flush()  # Ensure forked_conv is persisted before inserting messages

        # 5. Bulk-copy all history rows to the new session_id
        copy_messages_query = text("""
            INSERT INTO generic_agent_history (session_id, message, created_at, updated_at)
            SELECT :new_id, message, created_at, updated_at
            FROM generic_agent_history
            WHERE session_id = :source_id
            ORDER BY id ASC
        """)
        result = db.execute(copy_messages_query, {"new_id": new_conv_id, "source_id": conversation_id})
        messages_copied = result.rowcount
        log.info(f"[CONVERSATIONS] Copied {messages_copied} messages to forked conversation: {new_conv_id}")

        db.commit()

        log.info(f"[CONVERSATIONS] Fork complete: {conversation_id} (owner: {source.user_id}) -> {new_conv_id} (owner: {user_id})")
        return {
            "new_conversation_id": new_conv_id,
            "title": forked_conv.title,
            "messages_copied": messages_copied,
        }

    except HTTPException:
        raise
    except Exception as e:
        log.error(f"[CONVERSATIONS] Failed to fork conversation: {str(e)}")
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Fork failed: {str(e)}")


@router.get("/{conversation_id}/report")
async def get_conversation_report(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """
    Generate a premium PDF discussion report for a conversation.

    Returns a PDF file containing:
    - Executive summary (LLM-generated)
    - Topics discussed
    - Key insights and results
    - Tools used during the discussion
    - Recommendations and advice
    - Full conversation body

    Access rules: same as get_conversation_messages (owner or shared).
    """
    try:
        log.info(f"[REPORT] User {user_id} requesting PDF report for conversation: {conversation_id}")

        pdf_bytes = await generate_discussion_report_pdf(
            conversation_id=conversation_id,
            user_id=user_id,
            db=db,
        )

        from datetime import datetime as _dt
        from urllib.parse import quote as _quote
        filename = f"Rapport_Discussion_MindStateAI_{_dt.now().strftime('%Y-%m-%d')}.pdf"
        ascii_fallback = filename.encode("ascii", "replace").decode("ascii").replace("?", "_")
        encoded = _quote(filename, safe="")

        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": (
                    f'attachment; filename="{ascii_fallback}"; '
                    f"filename*=UTF-8''{encoded}"
                ),
                "Content-Length": str(len(pdf_bytes)),
            },
        )

    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except Exception as e:
        log.error(f"[REPORT] Failed to generate report: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Report generation failed: {str(e)}")


# ────────────────────────────────────────────────────────────────────
#  Generated artifacts (DOCX / PDF / XLSX / CSV / images) per conversation
# ────────────────────────────────────────────────────────────────────
@router.get("/{conversation_id}/assets")
def list_conversation_assets(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """
    Return all artifacts the chatbot has generated during this conversation,
    newest first. Same access rules as get_conversation_messages: owner full,
    non-owner read-only when conversation.is_shared.
    """
    conv = db.get(Conversation, conversation_id)
    if not conv:
        raise HTTPException(404, "Conversation not found")
    if conv.user_id != user_id and not getattr(conv, "is_shared", False):
        raise HTTPException(403, "Forbidden")

    assets = (
        db.query(ConversationAsset)
        .filter(ConversationAsset.conversation_id == conversation_id)
        .order_by(ConversationAsset.created_at.desc())
        .all()
    )
    return {
        "assets": [
            {
                "id": a.id,
                "filename": a.filename,
                "title": a.title,
                "format": a.format,
                "size_bytes": a.size_bytes,
                "download_url": a.download_url,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in assets
        ]
    }


@router.delete("/{conversation_id}/assets/{asset_id}")
def delete_conversation_asset(
    conversation_id: str,
    asset_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
):
    """Owner-only delete of a single generated asset record (file kept on
    disk — only the metadata reference is removed)."""
    conv = db.get(Conversation, conversation_id)
    if not conv:
        raise HTTPException(404, "Conversation not found")
    if conv.user_id != user_id:
        raise HTTPException(403, "Owner only")

    asset = db.get(ConversationAsset, asset_id)
    if not asset or asset.conversation_id != conversation_id:
        raise HTTPException(404, "Asset not found")

    db.delete(asset)
    db.commit()
    return {"deleted": True}
