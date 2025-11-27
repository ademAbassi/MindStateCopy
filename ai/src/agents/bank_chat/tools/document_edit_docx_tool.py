# ai/src/agents/bank_chat/tools/document_edit_docx_tool.py

import base64
import tempfile
from pydantic import BaseModel, Field
from docx import Document
from langchain_core.tools import StructuredTool


# ------------------------------
# Pydantic Models
# ------------------------------

class Replacement(BaseModel):
    find: str = Field(..., description="Exact text to search for in the document")
    replace: str = Field(..., description="Exact text to replace it with")


class WordEditInput(BaseModel):
    file_base64: str = Field(..., description="Base64-encoded .docx file")
    replacements: list[Replacement] = Field(
        ..., description="List of exact {'find': x, 'replace': y} pairs"
    )


# ------------------------------
# Internal utility functions
# ------------------------------

def replace_in_paragraph(paragraph, replacements: list[Replacement]):
    """Apply replacements inside a paragraph's runs."""
    for run in paragraph.runs:
        for rep in replacements:
            if rep.find in run.text:
                run.text = run.text.replace(rep.find, rep.replace)


def replace_in_block(block, replacements: list[Replacement]):
    """Recursively apply replacements in paragraphs and tables."""
    # Replace text in paragraphs
    for paragraph in block.paragraphs:
        replace_in_paragraph(paragraph, replacements)

    # Replace text in tables (cells)
    for table in block.tables:
        for row in table.rows:
            for cell in row.cells:
                replace_in_block(cell, replacements)


# ------------------------------
# Main DOCX Editing Function
# ------------------------------

def edit_word_document_inplace(file_base64: str, replacements: list[Replacement]):
    """
    Perform EXACT text replacements inside a .docx file.

    - Does NOT rewrite or paraphrase the document.
    - Does NOT modify formatting.
    - Only replaces occurrences of exact strings.
    """

    # Decode the uploaded file
    file_bytes = base64.b64decode(file_base64)

    # Write to a temporary file
    with tempfile.NamedTemporaryFile(delete=False, suffix=".docx") as tmp:
        tmp.write(file_bytes)
        src_path = tmp.name

    # Load docx
    doc = Document(src_path)

    # Apply replacements in body
    replace_in_block(doc, replacements)

    # Apply replacements in headers/footers
    for section in doc.sections:
        replace_in_block(section.header, replacements)
        replace_in_block(section.footer, replacements)

    # Save new file
    out_path = src_path.replace(".docx", "_edited.docx")
    doc.save(out_path)

    # Encode edited file to base64
    with open(out_path, "rb") as f:
        edited_b64 = base64.b64encode(f.read()).decode()

    return {
        "status": "success",
        "edited_docx_base64": edited_b64,
    }


# ------------------------------
# LangChain Tool Wrapper
# ------------------------------

edit_word_tool = StructuredTool(
    name="edit_word_document_inplace",
    description=(
        "Perform EXACT text replacements inside a .docx file. "
        "This tool does NOT rewrite the entire document. "
        "It only replaces the exact strings provided in the 'replacements' list. "
        "Requires: file_base64 and [{find: x, replace: y}]. "
        "Formatting and structure remain unchanged."
    ),
    func=edit_word_document_inplace,
    args_schema=WordEditInput,
)
