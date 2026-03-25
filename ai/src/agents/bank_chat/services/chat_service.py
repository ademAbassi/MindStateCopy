# ai/src/agents/bank_chat/services/chat_service.py
from urllib.parse import quote

from fastapi import UploadFile
from fastapi.responses import Response
from sqlalchemy.orm import Session

from .docx_edit_service import extract_docx_text
from .chat_files import upload_file_to_conversation, get_edited_file, clear_edited_file
from ..utils.logger import log


async def process_file_for_chat(
    file: UploadFile,
    user_input: str,
    conversation_id: str,
    db: Session
) -> str:
    """
    Process uploaded file: upload to MinIO, extract text.
    Returns enhanced message content with document preview.
    """
    file_bytes = await file.read()
    
    # Upload to MinIO via service
    upload_file_to_conversation(
        file_bytes=file_bytes,
        filename=file.filename,
        conversation_id=conversation_id,
        db=db
    )
    log.info(f"[CHAT_SERVICE] Uploaded file {file.filename} for conversation {conversation_id}")
    
    # Extract text for agent context
    doc_text = extract_docx_text(file_bytes)
    
    # Enhance message with document context
    return f"{user_input}\n\n[Document Preview]:\n{doc_text[:1000]}..."


def build_chat_response(
    conversation_id: str,
    assistant_message: str,
    file_received: bool,
    db: Session
):
    """
    Build appropriate response - either file download or JSON.
    Checks if tool created an edited file in MinIO and returns it.
    """
    # Check if there's an edited file in MinIO
    edited_bytes, filename = get_edited_file(conversation_id, db)
    
    if edited_bytes:
        # Clear the edited file reference after retrieving
        clear_edited_file(conversation_id, db)
        
        # Return edited file as downloadable response
        log.info(f"[CHAT_SERVICE] Returning edited file: {filename} ({len(edited_bytes)} bytes)")
        # URL-encode the message to handle Unicode characters in HTTP headers
        return Response(
            content=edited_bytes,
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={
                "Content-Disposition": f"attachment; filename=\"document.docx\"; filename*=UTF-8''{quote(filename)}",
                "X-Agent-Response": quote(assistant_message, safe='')
            }
        )
    
    # Standard JSON response (no file editing occurred)
    return {
        "conversation_id": conversation_id,
        "response": assistant_message,
        "file_received": file_received,
    }
