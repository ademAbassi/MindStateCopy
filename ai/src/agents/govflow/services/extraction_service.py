import re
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
            print("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
            return self.pdf.extract(file_path)
        if file_path.endswith(".docx"):
            return self.docx.extract(file_path)
        if file_path.endswith(".txt"):
            return self.txt.extract(file_path)

        raise ValueError("Unsupported file format",file_path)
    
   