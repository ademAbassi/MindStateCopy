# from ai.src.agents.govflow.tools.docx_reader import extract_text_from_docx
# from ai.src.agents.govflow.tools.txt_reader import extract_text_from_txt
# from ai.src.agents.govflow.tools.ocr_utils import extract_text_from_pdf
# from ai.src.agents.govflow.tools.pdf_chat_reader import extract_text_with_chat

# def extract_document_text(file_path: str):
#     """Extracts text content from various document formats (PDF, DOCX, TXT)."""
#     if file_path.endswith(".pdf"):
#         text = extract_text_from_pdf(file_path)
#         if not text or len(text.strip()) < 50:
#             text = extract_text_with_chat(file_path)
#         return text
#     elif file_path.endswith(".docx"):
#         return extract_text_from_docx(file_path)
#     elif file_path.endswith(".txt"):
#         return extract_text_from_txt(file_path)
#     else:
#         raise ValueError("Unsupported file format.")
from .pdf_service import PdfService
from .docx_service import DocxService
from .txt_service import TxtService

class ExtractionService:
    def __init__(self):
        self.pdf = PdfService()
        self.docx = DocxService()
        self.txt = TxtService()

    def extract_text(self, file_path: str):
        if file_path.endswith(".pdf"):
            return self.pdf.extract(file_path)
        if file_path.endswith(".docx"):
            return self.docx.extract(file_path)
        if file_path.endswith(".txt"):
            return self.txt.extract(file_path)

        raise ValueError("Unsupported file format")

