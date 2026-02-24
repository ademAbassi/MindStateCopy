# ai/src/generic_agents/api/routes/conversations.py
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import text

from ai.src.data.db import get_db
from ai.src.generic_agents.db.models import Conversation
from ai.src.generic_agents.services.agent import get_chat_history
from ai.src.generic_agents.services import file_service
from ai.src.generic_agents.utils.logger import log

router = APIRouter(prefix="/conversations", tags=["Conversations"])


@router.get("/{conversation_id}/messages")
def get_conversation_messages(
    conversation_id: str,
    user_id: str = Query(...),
    db: Session = Depends(get_db)
):
    """
    Get all messages from a conversation using SQLChatMessageHistory.
    Returns messages from the generic_agent_history table.
    """
    try:
        log.info(f"[CONVERSATIONS] Getting messages for conversation: {conversation_id}")
        
        # 1. Get conversation to verify ownership
        conversation = db.get(Conversation, conversation_id)
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found")
        
        # 2. Verify ownership
        if conversation.user_id != user_id:
            raise HTTPException(status_code=403, detail="Unauthorized access to conversation")
        
        # 3. Get messages from SQLChatMessageHistory
        chat_history = get_chat_history(conversation_id)
        messages = chat_history.messages
        
        # 4. Format messages for response (exclude system messages from UI)
        formatted_messages = []
        for msg in messages:
            # Skip system messages - they're for agent context only, not for display
            if msg.type == "system":
                continue
            
            # Build message object
            msg_obj = {
                "role": msg.type,  # "human" or "ai"
                "content": msg.content,
            }
            
            # Add file metadata if present (backward compatible)
            if hasattr(msg, "additional_kwargs") and msg.additional_kwargs.get("file"):
                msg_obj["file"] = msg.additional_kwargs["file"]
            
            formatted_messages.append(msg_obj)
        
        log.info(f"[CONVERSATIONS] Retrieved {len(formatted_messages)} messages")
        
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
        }
        
    except HTTPException:
        raise
    except Exception as e:
        log.info(f"[CONVERSATIONS] Failed to get messages: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to retrieve messages: {str(e)}")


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
        for conv in conversations:
            # Get chat history to fetch the last message
            chat_history = get_chat_history(conv.id)
            messages = chat_history.messages
            last = None
            
            # Get last non-system message for preview (skip system messages)
            non_system_msgs = [m for m in messages if m.type != "system"]
            if non_system_msgs:
                last_msg = non_system_msgs[-1]
                last = {
                    "role": last_msg.type,
                    "content": last_msg.content,
                }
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

