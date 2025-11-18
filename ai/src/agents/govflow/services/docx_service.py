import os
from docx import Document
# from langchain_core.tools import tool
class DocxService:
    def extract(self, path: str) -> str:

            """
            Extracts text from a DOCX file.
            Returns an empty string if extraction fails.
            """
            if not os.path.exists(path):
                print(f"[ERROR] File not found: {path}")
                return ""

            try:
                doc = Document(path)
                paragraphs = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
                return "\n".join(paragraphs)
            except Exception as e:
                print(f"[ERROR] Failed to extract text from DOCX file {path}: {e}")
                return ""

