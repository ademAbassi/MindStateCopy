# ai/src/agents/bank_chat/tools/docs_edit.py
from langchain_core.tools import StructuredTool
from pydantic import BaseModel
from typing import List
import base64

from ai.src.agents.bank_chat.services.docx_edit_service import (
    edit_word_document_inplace,
    Replacement
)


class ApplyDocEditsInput(BaseModel):
    file_base64: str
    operations: List[dict]



def _apply_doc_edits(file_base64: str, operations: List[dict]) -> str:
    """
    Applies text replacement operations to a DOCX document.
    Returns a base64-encoded version of the edited DOCX file.
    """

    # Decode input file
    original_bytes = base64.b64decode(file_base64)

    # Convert JSON operations → Replacement objects
    replacements = []

    for op in operations:
        # Operation type must be "replace"
        if op.get("type") != "replace":
            continue  # ignore unsupported operations (future safe)

        old_text = op.get("old_text")
        new_text = op.get("new_text")

        # Only valid replacements
        if old_text and new_text:
            replacements.append(Replacement(old_text, new_text))

    # Apply edits to the document
    edited_bytes = edit_word_document_inplace(original_bytes, replacements)

    # Return edited file encoded as base64
    return base64.b64encode(edited_bytes).decode()



apply_doc_edits_tool = StructuredTool.from_function(
    name="apply_doc_edits",
    description=(
        "Applies text replacement operations to a DOCX file. "
        "Input: base64 of the file + list of operations. "
        "Each operation must follow: "
        "{ 'type': 'replace', 'old_text': '...', 'new_text': '...' }. "
        "Returns: base64 of the edited DOCX."
    ),
    func=_apply_doc_edits,
    args_schema=ApplyDocEditsInput,
    return_direct=True
)
