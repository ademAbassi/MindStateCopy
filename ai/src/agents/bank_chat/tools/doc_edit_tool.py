# ai/src/agents/bank_chat/tools/doc_edit_tool.py

import base64
from io import BytesIO
from docx import Document
from typing import List, Dict
from langchain.tools import tool


def _apply_operations_to_docx_bytes(file_bytes: bytes, operations: List[Dict]):
    """
    Pure python-docx editing engine.
    Applies a list of {"find": "...", "replace": "..."} to the document.
    """
    doc = Document(BytesIO(file_bytes))

    for para in doc.paragraphs:
        for op in operations:
            old = op["find"]
            new = op["replace"]

            if old in para.text:
                para.text = para.text.replace(old, new)

    out = BytesIO()
    doc.save(out)
    return out.getvalue()


@tool
def apply_doc_edits_tool(file_base64: str, operations: List[Dict]) -> str:
    """
    Tool to apply JSON operations to a DOCX file.

    Params:
    - file_base64: Base64 string of the .docx file.
    - operations: List of {"find": "...", "replace": "..."}.

    Returns:
    - Base64 of the edited .docx file.
    """

    # Decode input file
    file_bytes = base64.b64decode(file_base64)

    # Apply editing operations
    edited_bytes = _apply_operations_to_docx_bytes(file_bytes, operations)

    # Encode edited docx back to base64
    return base64.b64encode(edited_bytes).decode()
