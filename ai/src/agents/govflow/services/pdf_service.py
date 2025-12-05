
# govflow/services/pdf_service.py
import os
# from pdfminer.high_level import extract_text_to_fp
from pdf2image import convert_from_path
import pytesseract

class PdfService:
    def extract(self, path: str) -> str:
        print("Extract text from PDF using pdfminer, fallback to OCR.")
            
        """Extract text from PDF using pdfminer, fallback to OCR."""
        # try:
        #     if not os.path.exists(path):
        #         print(f"[ERROR] File not found: {path}")
        #         return ""

        #     txt = extract_text_to_fp(path) or ""
        #     txt = txt.replace("\x00", "").strip()
        #     if len(txt) > 50:
        #         return txt
        #     print("[WARN] pdfminer extraction returned too little text, using OCR.")
           
        # except Exception as e:
        #    print(f"[WARN] pdfminer extraction failed for {path}: {e}")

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




# govflow/services/pdf_service.py
# import os
# from io import StringIO
# from pdfminer.high_level import extract_text
# from pdf2image import convert_from_path
# import pytesseract

# class PdfService:
#     def extract(self, path: str) -> str:
#         """Extract text from PDF using pdfminer, fallback to OCR."""
#         if not os.path.exists(path):
#             print(f"[ERROR] File not found: {path}")
#             return ""

#         # --- pdfminer extraction ---
#         try:
#             text = extract_text(path)  # extract_text returns a string directly
#             text = text.replace("\x00", "").strip()
#             if len(text) > 50:
#                 return text
#             print(f"[WARN] pdfminer extraction returned too little text for {path}, using OCR.")
#         except Exception as e:
#             print(f"[WARN] pdfminer extraction failed for {path}: {e}")

#         # --- fallback OCR ---
#         try:
#             pages = convert_from_path(path)
#             text_parts = []
#             for page in pages:
#                 page_text = pytesseract.image_to_string(page)
#                 text_parts.append(page_text)
#             return "\n".join(text_parts)
#         except Exception as e:
#             print(f"[ERROR] OCR extraction failed for {path}: {e}")
#             return ""

# # --- fonction de tests pour vérifier le texte extrait ---
# def test_extraction(folder_path: str):
#     service = PdfService()
#     for filename in os.listdir(folder_path):
#         file_path = os.path.join(folder_path, filename)
#         if not os.path.isfile(file_path):
#             continue
#         print(f"\n=== Lecture du fichier : {filename} ===")
#         text = service.extract(file_path)
#         print("--- Début extrait ---")
#         print(text[:500])  # affiche les 500 premiers caractères
#         print("--- Fin extrait ---\n")

# # Exemple d'utilisation
# if __name__ == "__main__":
#     dossier = input("Entrez le chemin du dossier contenant les factures PDF : ").strip()
#     test_extraction(dossier)
