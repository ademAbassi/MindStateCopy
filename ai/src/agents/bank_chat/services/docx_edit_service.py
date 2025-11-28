# ai/src/agents/bank_chat/services/docx_edit_service.py

from docx import Document
from io import BytesIO


class Replacement:
    def __init__(self, old_text: str, new_text: str):
        self.old_text = old_text
        self.new_text = new_text

def extract_docx_text(file_bytes: bytes) -> str:
    doc = Document(BytesIO(file_bytes))
    return "\n".join([p.text for p in doc.paragraphs])


def edit_word_document_inplace(file_bytes: bytes, replacements: list[Replacement]) -> bytes:
    """
    Applies text replacements to all paragraphs in a DOCX document.
    Returns the edited DOCX as raw bytes.
    """

    doc = Document(BytesIO(file_bytes))

    # Replace text in paragraphs
    for para in doc.paragraphs:
        for rep in replacements:
            if rep.old_text in para.text:
                para.text = para.text.replace(rep.old_text, rep.new_text)

    # Save edited document to bytes buffer
    output = BytesIO()
    doc.save(output)
    return output.getvalue()
