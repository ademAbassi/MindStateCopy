# ai/src/agents/bank_chat/services/chat_files.py
from fastapi import HTTPException, Depends
from sqlalchemy.orm import Session

from ..config import TEMP_DIR
from ..db.models import BankConversation
from ..utils.logger import log

from ai.src.clients.object.minio_storage import delete_file, upload_file, download_file
from ai.src.data.db import get_db


def upload_file_to_conversation(
        file_bytes: bytes,
        filename: str,
        conversation_id: str,
        db: Session = Depends(get_db)
) -> str:
    """
    Upload file to MinIO and save path to conversation.

    Returns:
        Object path in MinIO
    """
    # Build object path: bank_chat_files/{conversation_id}/{filename}
    object_path = f"bank_chat_files/{conversation_id}/{filename}"

    # Write to temp file and upload
    temp_path = TEMP_DIR / f"upload_{conversation_id}_{filename}"

    try:
        with open(temp_path, "wb") as f:
            f.write(file_bytes)

        upload_file(str(temp_path), object_name=object_path)
        log.info(f"[CHAT_FILES] Uploaded file to MinIO: {object_path}")

        # Update conversation record
        conversation = db.get(BankConversation, conversation_id)
        if conversation:
            conversation.uploaded_file_path = object_path
            conversation.uploaded_filename = filename
            db.commit()

        return object_path

    finally:
        # Cleanup temp file
        if temp_path.exists():
            temp_path.unlink()


def get_conversation_file(conversation_id: str, db: Session = Depends(get_db)) -> bytes:
    """
    Download uploaded file from MinIO.

    Returns:
        File bytes
    """
    log.info(f"[CHAT_FILES] Getting conversation file for: {conversation_id}")
    conversation = db.get(BankConversation, conversation_id)

    if not conversation or not conversation.uploaded_file_path:
        raise HTTPException(status_code=404, detail="No file uploaded in this conversation")

    # Download to temp file
    temp_path = TEMP_DIR / f"download_{conversation_id}"

    try:
        download_file(
            conversation.uploaded_file_path,
            str(temp_path)
        )

        with open(temp_path, "rb") as f:
            file_bytes = f.read()
        
        log.info(f"[CHAT_FILES] Downloaded file for conversation: {conversation_id}")
        return file_bytes

    finally:
        if temp_path.exists():
            temp_path.unlink()


def save_edited_file(conversation_id: str, edited_bytes: bytes, db: Session = Depends(get_db)) -> str:
    """
    Save edited file to MinIO.

    Returns:
        Object path in MinIO
    """
    conversation = db.get(BankConversation, conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")

    # Build object path
    original_filename = conversation.uploaded_filename or "document.docx"
    object_path = f"bank_chat_files/{conversation_id}/edited_{original_filename}"

    # Write to temp file and upload
    temp_path = TEMP_DIR / f"edited_{conversation_id}_{original_filename}"

    try:
        with open(temp_path, "wb") as f:
            f.write(edited_bytes)

        upload_file(str(temp_path), object_name=object_path)
        log.info(f"[CHAT_FILES] Saved edited file to MinIO: {object_path}")

        # Update conversation record
        conversation.edited_file_path = object_path
        db.commit()

        return object_path

    finally:
        if temp_path.exists():
            temp_path.unlink()


def get_edited_file(conversation_id: str, db: Session = Depends(get_db)) -> tuple[bytes, str] | tuple[None, None]:
    """
    Download edited file from MinIO.

    Returns:
        Tuple of (file_bytes, filename)
    """
    conversation = db.get(BankConversation, conversation_id)

    if not conversation or not conversation.edited_file_path:
        return None, None
    
    log.info(f"[CHAT_FILES] Getting edited file for: {conversation_id}")
    log.info(f"[CHAT_FILES] Edited file path in DB: {conversation.edited_file_path}")

    # Download to temp file
    temp_path = TEMP_DIR / f"download_edited_{conversation_id}"
    log.info(f"[CHAT_FILES] Temp file path: {temp_path}")

    try:
        download_file(
            conversation.edited_file_path,
            str(temp_path)
        )
        
        # Check if file was downloaded
        if not temp_path.exists():
            log.error(f"[CHAT_FILES] Temp file was not created after download!")
            return None, None
            
        file_size = temp_path.stat().st_size
        log.info(f"[CHAT_FILES] Downloaded temp file size: {file_size} bytes")

        with open(temp_path, "rb") as f:
            file_bytes = f.read()
        
        log.info(f"[CHAT_FILES] Read {len(file_bytes)} bytes from temp file")

        filename = f"edited_{conversation.uploaded_filename}" if conversation.uploaded_filename else "edited_document.docx"
        log.info(f"[CHAT_FILES] Returning filename: {filename}")
        return file_bytes, filename

    except Exception as e:
        log.error(f"[CHAT_FILES] Error downloading edited file: {e}")
        raise
    finally:
        if temp_path.exists():
            temp_path.unlink()


def clear_edited_file(conversation_id: str, db: Session = Depends(get_db)) -> None:
    """Clear edited file reference after download."""
    conversation = db.get(BankConversation, conversation_id)
    if conversation and conversation.edited_file_path:
        log.info(f"[CHAT_FILES] Clearing edited file for: {conversation_id}")
        # Delete from MinIO
        try:
            delete_file(conversation.edited_file_path)
            log.info(f"[CHAT_FILES] Deleted edited file from MinIO")
        except Exception as e:
            log.info(f"[CHAT_FILES] Failed to delete file from MinIO: {e}")

        conversation.edited_file_path = None
        db.commit()