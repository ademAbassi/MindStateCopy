# ai/src/agents/bank_chat/tools/docx_edit.py
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from typing import List

from ..services.chat_files import get_conversation_file, save_edited_file
from ..services.docx_edit_service import edit_word_document_inplace, Replacement
from ..utils.logger import log


# Global context set by route before agent execution
_CURRENT_CONVERSATION_ID = None
_CURRENT_DB_SESSION = None


def set_tool_context(conversation_id: str, db_session):
    """
    Set the current context for tool access.
    Called by route before running agent.
    """
    global _CURRENT_CONVERSATION_ID, _CURRENT_DB_SESSION
    _CURRENT_CONVERSATION_ID = conversation_id
    _CURRENT_DB_SESSION = db_session


def clear_tool_context():
    """Clear tool context after agent execution."""
    global _CURRENT_CONVERSATION_ID, _CURRENT_DB_SESSION
    _CURRENT_CONVERSATION_ID = None
    _CURRENT_DB_SESSION = None


class ApplyDocEditsInput(BaseModel):
    operations: List[dict] = Field(
        ...,
        description="List of replacement operations. Each operation must have: "
                    "{'type': 'replace', 'old_text': 'text to find', 'new_text': 'text to replace with'}"
    )


def _apply_doc_edits(operations: List[dict]) -> str:
    """
    Applies text replacement operations to the DOCX document stored in MinIO.
    The edited file is saved back to MinIO for the route to return.
    """
    global _CURRENT_CONVERSATION_ID, _CURRENT_DB_SESSION
    
    log.info(f"[DOCX_EDIT_TOOL] Applying {len(operations)} operations")
    
    if not _CURRENT_CONVERSATION_ID or not _CURRENT_DB_SESSION:
        log.info("[DOCX_EDIT_TOOL] No active conversation context or db session")
        return "Error: No active conversation context. Please upload a document first."
    
    # Get file from MinIO via service
    try:
        original_bytes = get_conversation_file(_CURRENT_CONVERSATION_ID, _CURRENT_DB_SESSION)
        log.info(f"[DOCX_EDIT_TOOL] Retrieved document ({len(original_bytes)} bytes)")
    except Exception as e:
        log.info(f"[DOCX_EDIT_TOOL] Failed to get document: {e}")
        return f"Error: No document uploaded in this conversation. Please upload a DOCX file first. ({str(e)})"
    
    # Convert JSON operations → Replacement objects
    replacements = []
    
    for op in operations:
        # Operation type must be "replace"
        if op.get("type") != "replace":
            continue  # ignore unsupported operations (future safe)
        
        old_text = op.get("old_text")
        new_text = op.get("new_text")
        
        # Only valid replacements
        if old_text is not None and new_text is not None:
            replacements.append(Replacement(old_text, new_text))
    
    if not replacements:
        log.info("[DOCX_EDIT_TOOL] No valid replacement operations")
        return "Error: No valid replacement operations provided."
    
    # Apply edits to the document
    try:
        edited_bytes = edit_word_document_inplace(original_bytes, replacements)
        log.info(f"[DOCX_EDIT_TOOL] Applied {len(replacements)} replacements")
    except Exception as e:
        log.info(f"[DOCX_EDIT_TOOL] Failed to edit document: {e}")
        return f"Error: Failed to edit document. {str(e)}"
    
    # Save edited file back to MinIO
    try:
        save_edited_file(_CURRENT_CONVERSATION_ID, edited_bytes, _CURRENT_DB_SESSION)
        log.info("[DOCX_EDIT_TOOL] Saved edited document to MinIO")
    except Exception as e:
        log.info(f"[DOCX_EDIT_TOOL] Failed to save document: {e}")
        return f"Error: Failed to save edited document. {str(e)}"
    
    # Return success message
    log.info(f"[DOCX_EDIT_TOOL] Document edited successfully with {len(replacements)} replacement(s)")
    return f"Document edited successfully! Applied {len(replacements)} replacement(s)."


apply_doc_edits_tool = StructuredTool.from_function(
    name="apply_doc_edits",
    description=(
        "Applies exact text replacement operations to the uploaded DOCX file. "
        "Use this tool when the user asks to edit, modify, replace, or update text in their document. "
        "Each operation must follow the format: "
        "{'type': 'replace', 'old_text': 'exact text to find', 'new_text': 'replacement text'}. "
        "You can provide multiple operations in a single call. "
        "The tool will return a success message, and the edited file will be returned to the user."
    ),
    func=_apply_doc_edits,
    args_schema=ApplyDocEditsInput,
    return_direct=False  # Allow agent to respond to user
)
