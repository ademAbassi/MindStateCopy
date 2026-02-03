# ai/src/agents/finance_agent2/services/finance_chat_service.py
"""
Main service for finance chat conversations.
Handles conversation lifecycle and agent interactions.
"""
from pathlib import Path
from typing import List, Tuple, Optional, AsyncGenerator
from uuid import uuid4
import tempfile

from fastapi import UploadFile
from sqlalchemy.orm import Session
from langchain_core.messages import HumanMessage, AIMessage

from ..db.models import FinanceConversation
from ..services.agent import create_finance_agent, run_agent, get_chat_history
from ..services.file_service import file_service
from ..tools.finance_tool import set_finance_context, clear_finance_context, set_tool_context, clear_tool_context
from ..config import TEMP_DIR
from ..utils.logger import log


def create_conversation(user_id: str, title: str, db: Session) -> FinanceConversation:
    """
    Create a new finance conversation.
    
    Args:
        user_id: The user ID
        title: Conversation title (usually first message)
        db: Database session
        
    Returns:
        The created conversation
    """
    conversation = FinanceConversation(
        id=str(uuid4()),
        user_id=user_id,
        title=title[:50] if title else "New Conversation"
    )
    
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    
    log.info(f"[SERVICE] Created conversation: {conversation.id} for user: {user_id}")
    return conversation


def get_conversation(conversation_id: str, db: Session) -> Optional[FinanceConversation]:
    """
    Get a conversation by ID.
    
    Args:
        conversation_id: The conversation ID
        db: Database session
        
    Returns:
        The conversation or None
    """
    return db.query(FinanceConversation).filter(
        FinanceConversation.id == conversation_id
    ).first()


def list_conversations(
    user_id: str, 
    limit: int, 
    offset: int, 
    db: Session
) -> Tuple[List[FinanceConversation], int]:
    """
    List conversations for a user with pagination.
    
    Args:
        user_id: The user ID
        limit: Maximum number of results
        offset: Number of results to skip
        db: Database session
        
    Returns:
        Tuple of (conversations list, total count)
    """
    query = db.query(FinanceConversation).filter(
        FinanceConversation.user_id == user_id
    ).order_by(FinanceConversation.updated_at.desc())
    
    total = query.count()
    conversations = query.offset(offset).limit(limit).all()
    
    return conversations, total


def delete_conversation(conversation_id: str, db: Session) -> bool:
    """
    Delete a conversation and its history.
    
    Args:
        conversation_id: The conversation ID
        db: Database session
        
    Returns:
        True if deleted, False if not found
    """
    conversation = get_conversation(conversation_id, db)
    if not conversation:
        return False
    
    # Clear tool context
    clear_finance_context(conversation_id)
    
    # Delete chat history
    chat_history = get_chat_history(conversation_id)
    chat_history.clear()
    
    # Delete conversation
    db.delete(conversation)
    db.commit()
    
    log.info(f"[SERVICE] Deleted conversation: {conversation_id}")
    return True


async def process_uploaded_file(
    file: UploadFile,
    conversation_id: str,
    db: Session
) -> dict:
    """
    Process an uploaded file and set up the analysis context.
    
    Args:
        file: The uploaded file
        conversation_id: The conversation ID
        db: Database session
        
    Returns:
        File processing result with overview and warnings
    """
    log.info(f"[SERVICE] Processing file: {file.filename} for conversation: {conversation_id}")
    
    # Read file content
    content = await file.read()
    file_size = len(content)
    
    # Save to temp location
    suffix = Path(file.filename).suffix.lower()
    temp_path = TEMP_DIR / f"{uuid4()}{suffix}"
    temp_path.write_bytes(content)
    
    try:
        # Step 1: Validate file (size and extension)
        validation_result = file_service.validate_file_upload(temp_path, file_size)
        warnings = validation_result.get("warnings", [])
        
        log.info(
            f"[SERVICE] File validation passed: {file.filename}, "
            f"size: {file_size / 1024 / 1024:.1f} MB, "
            f"category: {validation_result['size_category']}"
        )
        
        # Step 2: Read the file
        df = file_service.read_file(temp_path)
        
        # Step 3: Validate DataFrame (row count)
        df_validation = file_service.validate_dataframe(df)
        warnings.extend(df_validation.get("warnings", []))
        
        # Get overview
        overview = file_service.get_file_overview(df)
        description = file_service.generate_description(df)
        
        # Set context for tools
        set_finance_context(conversation_id, df, {
            "filename": file.filename,
            "rows": len(df),
            "columns": list(df.columns)
        })
        
        # Update conversation with file info
        conversation = get_conversation(conversation_id, db)
        if conversation:
            conversation.uploaded_filename = file.filename
            db.commit()
        
        log.info(f"[SERVICE] File processed: {len(df)} rows, {len(df.columns)} columns")
        
        return {
            "success": True,
            "filename": file.filename,
            "file_size_mb": round(file_size / 1024 / 1024, 2),
            "size_category": validation_result["size_category"],
            "rows": len(df),
            "columns": list(df.columns),
            "overview": overview,
            "description": description,
            "warnings": warnings,
            "message": validation_result["message"]
        }
        
    except ValueError as e:
        # Validation errors (file too large, too many rows, etc.)
        log.error(f"[SERVICE] File validation failed: {e}")
        temp_path.unlink(missing_ok=True)
        raise
    except Exception as e:
        # Other processing errors
        log.error(f"[SERVICE] File processing failed: {e}")
        temp_path.unlink(missing_ok=True)
        raise
    finally:
        # Clean up temp file if still exists
        if temp_path.exists():
            temp_path.unlink(missing_ok=True)




def run_agent_with_history(
    conversation_id: str,
    user_message: str,
    db: Session,
    file_context: str = None
) -> str:
    """
    Run the agent with conversation history.
    
    Args:
        conversation_id: The conversation ID
        user_message: The user's message
        db: Database session
        streaming: Whether to use streaming
        file_context: Optional context about uploaded file
        
    Returns:
        The agent's response
    """
    # Get chat history
    chat_history = get_chat_history(conversation_id)
    
    # Build the message (optionally include file context)
    if file_context:
        full_message = f"{file_context}\n\nUser message: {user_message}"
    else:
        full_message = user_message
    
    # Add user message
    chat_history.add_user_message(full_message)
    
    # Set tool context
    set_tool_context(conversation_id)
    
    try:
        # Create agent and run
        agent = create_finance_agent(streaming=False)
        result = run_agent(agent, chat_history.messages, conversation_id=conversation_id)
        
        # Extract response
        response_message = result["messages"][-1]
        response_text = response_message.content if hasattr(response_message, 'content') else str(response_message)
        
        # Add assistant message to history
        chat_history.add_ai_message(response_text)
        
        return response_text
    finally:
        clear_tool_context()


