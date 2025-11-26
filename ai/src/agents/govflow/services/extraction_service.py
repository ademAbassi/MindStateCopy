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

def main():
    service = ExtractionService()

    # Demander le chemin du fichier à tester
    file_path = input("Entrez le chemin du fichier à tester : ").strip()

    try:
        text = service.extract_text(file_path)
        print("\n===== TEXTE EXTRAIT =====\n")
        print(text)
        print("\n==========================\n")

    except Exception as e:
        print(f"Erreur : {e}")

if __name__ == "__main__" or __name__.endswith("extraction_service"):
    main()

   