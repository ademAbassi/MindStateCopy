# ai/src/agents/bank_chat/tools/docx_edit.py
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from typing import List
import base64

from ai.src.agents.bank_chat.services.docx_edit_service import edit_word_document_inplace, Replacement
from ai.src.agents.bank_chat.services.session_context import SessionContext


# Global variable to store current session_id (set by the endpoint)
_CURRENT_SESSION_ID = None


def set_current_session_id(session_id: str):
    """Set the current session ID for tool access."""
    global _CURRENT_SESSION_ID
    _CURRENT_SESSION_ID = session_id


class ApplyDocEditsInput(BaseModel):
    operations: List[dict] = Field(
        ...,
        description="List of replacement operations. Each operation must have: "
                    "{'type': 'replace', 'old_text': 'text to find', 'new_text': 'text to replace with'}"
    )


def _apply_doc_edits(operations: List[dict]) -> str:
    """
    Applies text replacement operations to the DOCX document stored in session.
    Returns a base64-encoded version of the edited DOCX file.
    """
    global _CURRENT_SESSION_ID
    
    if not _CURRENT_SESSION_ID:
        return "Error: No active session found. Please upload a document first."
    
    # Get file from session context
    file_base64 = SessionContext.get_file(_CURRENT_SESSION_ID)
    
    if not file_base64:
        return "Error: No document uploaded in this session. Please upload a DOCX file first."
    
    # Decode input file
    try:
        original_bytes = base64.b64decode(file_base64)
    except Exception as e:
        return f"Error: Failed to decode file. {str(e)}"
    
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
        return "Error: No valid replacement operations provided."
    
    # Apply edits to the document
    try:
        edited_bytes = edit_word_document_inplace(original_bytes, replacements)
    except Exception as e:
        return f"Error: Failed to edit document. {str(e)}"
    
    # Store edited file back in session (so endpoint can return it)
    edited_base64 = base64.b64encode(edited_bytes).decode()
    SessionContext.set(_CURRENT_SESSION_ID, "edited_file_base64", edited_base64)
    
    # Return success message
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
