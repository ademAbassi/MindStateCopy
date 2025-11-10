

from langchain_core.tools import tool
from docx import Document

@tool
def extract_text_from_docx(path: str) -> str:
    
    try:
        doc = Document(path)
        paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
        return "\n".join(paragraphs)
    except Exception as e:
        return f"[ERROR] Failed to extract text from DOCX file {path}: {e}"
