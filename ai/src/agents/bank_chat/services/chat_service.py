# ai/src/agents/bank_chat/services/chat_service.py
import base64
import logging

from fastapi import UploadFile
from fastapi.responses import Response

from .docx_edit_service import extract_docx_text
from .session_context import SessionContext

log = logging.getLogger(__name__)


async def process_file_for_chat(
    file: UploadFile,
    user_input: str,
    session_id: str
) -> str:
    """
    Process uploaded file: encode, store in session, extract text.
    Returns enhanced message content with document preview.
    """
    file_bytes = await file.read()
    file_b64 = base64.b64encode(file_bytes).decode("utf-8")
    
    # Store file in session context for tools to access
    SessionContext.set_file(session_id, file_b64)
    
    # Extract text for agent context
    doc_text = extract_docx_text(file_bytes)
    
    # Enhance message with document context
    return f"{user_input}\n\n[Document Preview]:\n{doc_text[:1000]}..."


def build_chat_response(
    session_id: str,
    assistant_message: str,
    file_received: bool
):
    """
    Build appropriate response - either file download or JSON.
    Checks if tool created an edited file and returns it, otherwise returns JSON.
    """
    edited_file_b64 = SessionContext.get(session_id, "edited_file_base64")
    
    if edited_file_b64:
        # Clear the edited file from session after retrieving
        SessionContext.set(session_id, "edited_file_base64", None)
        
        # Return edited file as downloadable response
        edited_bytes = base64.b64decode(edited_file_b64)
        return Response(
            content=edited_bytes,
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={
                "Content-Disposition": "attachment; filename=edited_document.docx",
                "X-Agent-Response": assistant_message
            }
        )
    
    # Standard JSON response (no file editing occurred)
    return {
        "response": assistant_message,
        "file_received": file_received,
    }
