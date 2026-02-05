# ai/src/agents/finance_agent2/services/chat_files.py
"""
Service for handling file uploads in chat conversations.
Manages Excel/CSV file processing and storage.
"""
from pathlib import Path
from typing import Dict, Any, Optional, Tuple
from uuid import uuid4
import tempfile

from fastapi import UploadFile
from sqlalchemy.orm import Session

from ..db.models import FinanceConversation, FinanceFile
from ..config import MINIO_FINANCE_FILES_PREFIX, TEMP_DIR
from ..utils.logger import log


async def handle_file_upload(
    file: UploadFile,
    conversation_id: str,
    db: Session
) -> Tuple[str, Dict[str, Any]]:
    """
    Handle file upload for a conversation.
    
    Args:
        file: The uploaded file
        conversation_id: The conversation ID
        db: Database session
        
    Returns:
        Tuple of (minio_path, file_metadata)
    """
    log.info(f"[CHAT_FILES] Handling file upload: {file.filename} for conversation: {conversation_id}")
    
    # Validate file type
    allowed_extensions = ['.xlsx', '.xls', '.csv']
    suffix = Path(file.filename).suffix.lower()
    
    if suffix not in allowed_extensions:
        raise ValueError(f"Unsupported file type: {suffix}. Allowed: {allowed_extensions}")
    
    # Read file content
    content = await file.read()
    
    # Save to temporary location
    temp_path = TEMP_DIR / f"{uuid4()}{suffix}"
    temp_path.write_bytes(content)
    
    try:
        # TODO: Upload to MinIO
        minio_path = f"{MINIO_FINANCE_FILES_PREFIX}{conversation_id}/{file.filename}"
        
        # TODO: Process file to extract metadata
        metadata = {
            "filename": file.filename,
            "file_type": suffix.replace(".", ""),
            "size": len(content),
            "minio_path": minio_path
        }
        
        # Update conversation with file info
        conversation = db.query(FinanceConversation).filter(
            FinanceConversation.id == conversation_id
        ).first()
        
        if conversation:
            conversation.uploaded_file_path = minio_path
            conversation.uploaded_filename = file.filename
            db.commit()
        
        log.info(f"[CHAT_FILES] File uploaded successfully: {minio_path}")
        return minio_path, metadata
        
    finally:
        # Clean up temp file
        temp_path.unlink(missing_ok=True)


def get_conversation_file(
    conversation_id: str,
    db: Session
) -> Optional[Dict[str, Any]]:
    """
    Get file information for a conversation.
    
    Args:
        conversation_id: The conversation ID
        db: Database session
        
    Returns:
        File metadata or None
    """
    conversation = db.query(FinanceConversation).filter(
        FinanceConversation.id == conversation_id
    ).first()
    
    if not conversation or not conversation.uploaded_file_path:
        return None
    
    return {
        "minio_path": conversation.uploaded_file_path,
        "filename": conversation.uploaded_filename
    }


async def download_conversation_file(
    conversation_id: str,
    db: Session
) -> Optional[bytes]:
    """
    Download a conversation's file from MinIO.
    
    Args:
        conversation_id: The conversation ID
        db: Database session
        
    Returns:
        File content bytes or None
    """
    file_info = get_conversation_file(conversation_id, db)
    
    if not file_info:
        return None
    
    # TODO: Download from MinIO
    log.info(f"[CHAT_FILES] Download requested for: {file_info['minio_path']}")
    
    return None  # Placeholder
