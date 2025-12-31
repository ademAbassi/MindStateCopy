# ai/src/generic_agents/services/file_service.py
import os
import time
from typing import List, Optional
from openai import OpenAI
from dotenv import load_dotenv
from sqlalchemy.orm import Session

from ai.src.platform_core.db.models import Workspace

from ..db.models import Conversation
from ..utils.logger import log

load_dotenv()

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY_WORKSPACES_FILES"))


def wait_for_vector_store_ready(vector_store_id: str, max_wait_seconds: int = 60) -> bool:
    """ Wait for vector store to finish indexing files """
    log.info(f"[FILE_SERVICE] Waiting for vector store to be ready: {vector_store_id}")
    start_time = time.time()
    
    while time.time() - start_time < max_wait_seconds:
        try:
            vector_store = client.vector_stores.retrieve(vector_store_id)
            
            # Check if all files are indexed
            file_counts = vector_store.file_counts
            total_files = file_counts.total
            completed_files = file_counts.completed
            
            log.info(f"[FILE_SERVICE] Vector store status - Total: {total_files}, Completed: {completed_files}, Status: {vector_store.status}")
            
            # CRITICAL: Check that files are actually recognized (total > 0) AND all completed
            # Don't trust status='completed' alone - it can be completed with 0 files!
            if total_files > 0 and completed_files >= total_files:
                log.info(f"[FILE_SERVICE] Vector store ready - {completed_files}/{total_files} files indexed")
                return True
            
            # If failed, return False
            if vector_store.status == "failed":
                log.info(f"[FILE_SERVICE] Vector store indexing failed")
                return False
            
            # Wait a bit before checking again
            time.sleep(2)  # Check every 2 seconds
                
        except Exception as e:
            log.info(f"[FILE_SERVICE] Error checking vector store status: {str(e)}")
            return False
    
    log.info(f"[FILE_SERVICE] Timeout waiting for vector store to be ready")
    return False


def upload_file_to_openai(file_path: str) -> str:
    """ Upload a file to OpenAI for use with assistants/vector stores """
    log.info(f"[FILE_SERVICE] Uploading file to OpenAI: {file_path}")
    with open(file_path, "rb") as file:
        uploaded_file = client.files.create(
            file=file,
            purpose="assistants"
        )
    log.info(f"[FILE_SERVICE] File uploaded - OpenAI ID: {uploaded_file.id}")
    return uploaded_file.id


def upload_file_bytes_to_openai(file_bytes: bytes, filename: str) -> str:
    """ Upload file bytes to OpenAI """
    log.info(f"[FILE_SERVICE] Uploading file bytes to OpenAI: {filename}")
    uploaded_file = client.files.create(
        file=(filename, file_bytes),
        purpose="assistants"
    )
    log.info(f"[FILE_SERVICE] File uploaded - OpenAI ID: {uploaded_file.id}")
    return uploaded_file.id


def get_workspace_vector_store(workspace_id: str, db: Session) -> Optional[str]:
    """ Get workspace vector store ID from database """
    workspace = db.get(Workspace, workspace_id)
    return workspace.vector_store_id if workspace else None


def create_workspace_vector_store(workspace_id: str, file_ids: List[str]) -> str:
    """ Create a workspace-wide vector store """
    log.info(f"[FILE_SERVICE] Creating workspace vector store - Workspace: {workspace_id}, Files: {len(file_ids)}")
    vector_store = client.vector_stores.create(
        name=f"workspace_{workspace_id}",
        file_ids=file_ids
    )
    log.info(f"[FILE_SERVICE] Workspace vector store created - ID: {vector_store.id}")
    return vector_store.id


def add_file_to_workspace_vector_store(workspace_id: str, openai_file_id: str, db: Session):
    """ Add a file to workspace vector store (create if doesn't exist) """

    workspace = db.get(Workspace, workspace_id)
    if not workspace:
        log.info(f"[FILE_SERVICE] Workspace not found: {workspace_id}")
        return
    
    # Get or create workspace vector store
    if workspace.vector_store_id:
        # Add to existing vector store
        log.info(f"[FILE_SERVICE] Adding file to existing workspace vector store: {workspace.vector_store_id}")
        client.vector_stores.file_batches.create(
            vector_store_id=workspace.vector_store_id,
            file_ids=[openai_file_id]
        )
    else:
        # Create new vector store
        vector_store_id = create_workspace_vector_store(workspace_id, [openai_file_id])
        workspace.vector_store_id = vector_store_id
        db.commit()
        log.info(f"[FILE_SERVICE] Created new workspace vector store: {vector_store_id}")


def get_conversation_vector_store(conversation_id: str, db: Session) -> Optional[str]:
    """ Get conversation vector store ID from database """
    conversation = db.get(Conversation, conversation_id)
    return conversation.vector_store_id if conversation else None


def create_conversation_vector_store(conversation_id: str, file_ids: List[str]) -> str:
    """ Create a conversation-specific vector store """
    log.info(f"[FILE_SERVICE] Creating conversation vector store - Conversation: {conversation_id}, Files: {len(file_ids)}")
    vector_store = client.vector_stores.create(
        name=f"conversation_{conversation_id}",
        file_ids=file_ids
    )
    log.info(f"[FILE_SERVICE] Conversation vector store created - ID: {vector_store.id}")
    return vector_store.id


def add_file_to_conversation_vector_store(conversation_id: str, openai_file_id: str, db: Session):
    """ Add a file to conversation vector store (create if doesn't exist) """

    conversation = db.get(Conversation, conversation_id)
    if not conversation:
        log.info(f"[FILE_SERVICE] Conversation not found: {conversation_id}")
        return
    
    # Track file ID in conversation
    if conversation.openai_file_ids is None:
        conversation.openai_file_ids = []
    if openai_file_id not in conversation.openai_file_ids:
        conversation.openai_file_ids.append(openai_file_id)
    
    # Get or create conversation vector store
    if conversation.vector_store_id:
        # Add to existing vector store
        log.info(f"[FILE_SERVICE] Adding file to existing conversation vector store: {conversation.vector_store_id}")
        client.vector_stores.file_batches.create(
            vector_store_id=conversation.vector_store_id,
            file_ids=[openai_file_id]
        )
        vector_store_id = conversation.vector_store_id
    else:
        # Create new vector store
        vector_store_id = create_conversation_vector_store(conversation_id, [openai_file_id])
        conversation.vector_store_id = vector_store_id
        log.info(f"[FILE_SERVICE] Created new conversation vector store: {vector_store_id}")
    
    db.commit()
    
    log.info(f"[FILE_SERVICE] Waiting for file indexing to complete...")
    is_ready = wait_for_vector_store_ready(vector_store_id, max_wait_seconds=30)
    if is_ready:
        log.info(f"[FILE_SERVICE] File indexed and ready for search")
    else:
        log.info(f"[FILE_SERVICE] Warning: File may not be fully indexed yet")


def remove_file_from_vector_store(vector_store_id: str, file_id: str) -> None:
    """ Remove a file from a vector store """
    try:
        log.info(f"[FILE_SERVICE] Removing file {file_id} from vector store {vector_store_id}")
        client.vector_stores.files.delete(
            vector_store_id=vector_store_id,
            file_id=file_id
        )
        log.info(f"[FILE_SERVICE] File removed from vector store successfully")
    except Exception as e:
        log.info(f"[FILE_SERVICE] Failed to remove file from vector store: {str(e)}")
        # Don't raise - continue with deletion even if vector store removal fails


def delete_vector_store(vector_store_id: str) -> None:
    """ Delete a vector store (cleanup) """
    log.info(f"[FILE_SERVICE] Deleting vector store: {vector_store_id}")
    client.vector_stores.delete(vector_store_id)


def delete_file(file_id: str) -> None:
    """ Delete a file from OpenAI (cleanup) """
    log.info(f"[FILE_SERVICE] Deleting OpenAI file: {file_id}")
    client.files.delete(file_id)


def add_files_to_vector_store(vector_store_id: str, file_ids: List[str]) -> None:
    """ Add multiple files to a vector store at once """
    if not file_ids:
        return
    
    log.info(f"[FILE_SERVICE] Adding {len(file_ids)} files to vector store {vector_store_id}")
    client.vector_stores.file_batches.create(
        vector_store_id=vector_store_id,
        file_ids=file_ids
    )


def sync_conversation_files_to_workspace(conversation_id: str, db: Session) -> None:
    """
    Sync all conversation files to workspace vector store.
    Called when enable_workspace_files toggle is turned ON.
    """
    log.info(f"[FILE_SERVICE] Syncing conversation files to workspace - Conversation: {conversation_id}")
    
    conversation = db.get(Conversation, conversation_id)
    if not conversation:
        log.info(f"[FILE_SERVICE] Conversation not found: {conversation_id}")
        return
    
    workspace_id = conversation.workspace_id
    file_ids = conversation.openai_file_ids or []
    
    if not file_ids:
        log.info(f"[FILE_SERVICE] No files to sync for conversation {conversation_id}")
        return
    
    log.info(f"[FILE_SERVICE] Found {len(file_ids)} files to sync")
    
    # Get or create workspace vector store
    workspace = db.get(Workspace, workspace_id)
    if not workspace:
        log.info(f"[FILE_SERVICE] Workspace not found: {workspace_id}")
        return
    
    if not workspace.vector_store_id:
        # Create workspace vector store with conversation files
        log.info(f"[FILE_SERVICE] Creating workspace vector store with conversation files")
        workspace.vector_store_id = create_workspace_vector_store(
            workspace_id,
            file_ids
        )
        db.commit()
    else:
        # Add conversation files to existing workspace vector store
        log.info(f"[FILE_SERVICE] Adding conversation files to existing workspace vector store")
        add_files_to_vector_store(workspace.vector_store_id, file_ids)
    
    log.info(f"[FILE_SERVICE] Successfully synced {len(file_ids)} files to workspace vector store")


def get_agent_vector_store(conversation_id: str, db: Session) -> Optional[str]:
    """
    Get the appropriate vector store ID for the agent based on toggle state.
    
    Returns:
    - Workspace vector store ID if enable_workspace_files is True
    - Conversation vector store ID if enable_workspace_files is False
    - None if no vector store exists
    """
    conversation = db.get(Conversation, conversation_id)
    if not conversation:
        log.info(f"[FILE_SERVICE] Conversation not found: {conversation_id}")
        return None
    
    if conversation.enable_workspace_files:
        # Use workspace vector store (includes workspace + synced conversation files)
        workspace = db.get(Workspace, conversation.workspace_id)
        vector_store_id = workspace.vector_store_id if workspace else None
        log.info(f"[FILE_SERVICE] Using workspace vector store: {vector_store_id}")
        return vector_store_id
    else:
        # Use conversation vector store (isolated)
        vector_store_id = conversation.vector_store_id
        log.info(f"[FILE_SERVICE] Using conversation vector store: {vector_store_id}")
        return vector_store_id
