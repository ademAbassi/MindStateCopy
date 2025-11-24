
# govflow/services/pdf_service.py
import os
#from pdfminer.high_level import extract_text_to_fp
from pdf2image import convert_from_path
import pytesseract

class PdfService:
    def extract(self, path: str) -> str:
            
        """Extract text from PDF using pdfminer, fallback to OCR."""
        try:
            if not os.path.exists(path):
                print(f"[ERROR] File not found: {path}")
                return ""

            txt = "" #extract_text_to_fp(path) or ""
            txt = txt.replace("\x00", "").strip()
            if len(txt) > 50:
                return txt
            # print("[WARN] pdfminer extraction returned too little text, using OCR.")
            print(f"pdfminer extraction returned too little text, using OCR.")
        except Exception as e:
            print(f"pdfminer extraction")
            # print(f"[WARN] pdfminer extraction failed for {path}: {e}")

        try:
            pages = convert_from_path(path)
            text_parts = []
            for i, page in enumerate(pages, start=1):
                page_text = pytesseract.image_to_string(page)
                text_parts.append(page_text)
            return "\n".join(text_parts)
        except Exception as e:
            print(f"[ERROR] OCR extraction failed for {path}: {e}")
            return ""
