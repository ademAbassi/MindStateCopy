# ai/src/agents/bank_chat/services/docx_edit_service.py
from docx import Document
from io import BytesIO

from ..utils.logger import log


class Replacement:
    def __init__(self, old_text: str, new_text: str):
        self.old_text = old_text
        self.new_text = new_text


def extract_docx_text(file_bytes: bytes) -> str:
    """ Extract all text from a DOCX document for preview/context """
    log.info(f"[DOCX_EDIT] Extracting text from document ({len(file_bytes)} bytes)")
    doc = Document(BytesIO(file_bytes))
    text_parts = []
    
    # Extract from paragraphs
    for para in doc.paragraphs:
        if para.text.strip():
            text_parts.append(para.text)
    
    # Extract from tables
    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                if cell.text.strip():
                    text_parts.append(cell.text)
    
    log.info(f"[DOCX_EDIT] Extracted {len(text_parts)} text parts")
    return "\n".join(text_parts)


def _replace_in_runs(paragraph, replacements: list[Replacement]) -> None:
    """
    Apply replacements at the run level to preserve formatting.
    This ensures bold, italic, colors, etc. are maintained.
    """
    for run in paragraph.runs:
        for rep in replacements:
            if rep.old_text in run.text:
                run.text = run.text.replace(rep.old_text, rep.new_text)


def _replace_in_paragraph(paragraph, replacements: list[Replacement]) -> None:
    """ Apply replacements in a paragraph """
    _replace_in_runs(paragraph, replacements)


def _replace_in_block(block, replacements: list[Replacement]) -> None:
    """
    Recursively apply replacements in paragraphs and tables within a block.
    A block can be the document body, a header, footer, or table cell.
    """
    # Replace in paragraphs
    for paragraph in block.paragraphs:
        _replace_in_paragraph(paragraph, replacements)
    
    # Replace in tables
    for table in block.tables:
        for row in table.rows:
            for cell in row.cells:
                _replace_in_block(cell, replacements)


def edit_word_document_inplace(file_bytes: bytes, replacements: list[Replacement]) -> bytes:
    """
    Applies text replacements to all parts of a DOCX document:
    - Paragraphs
    - Tables
    - Headers
    - Footers
    
    Preserves formatting by working at the run level.
    Returns the edited DOCX as raw bytes.
    """
    log.info(f"[DOCX_EDIT] Applying {len(replacements)} replacements to document")
    doc = Document(BytesIO(file_bytes))
    
    # Replace in document body
    _replace_in_block(doc, replacements)
    
    # Replace in headers and footers for all sections
    for section in doc.sections:
        # Headers
        _replace_in_block(section.header, replacements)
        # Footers
        _replace_in_block(section.footer, replacements)
    
    # Save edited document to bytes buffer
    output = BytesIO()
    doc.save(output)
    out_bytes = output.getvalue()
    log.info(f"[DOCX_EDIT] Document edited successfully. Input: {len(file_bytes)} bytes, Output: {len(out_bytes)} bytes")
    return out_bytes
