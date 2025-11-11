import pypdfium2

import os
from dotenv import load_dotenv

load_dotenv()

dir_path = os.getenv("DIR_PATH")

class Parser:  
    def __init__(self, pdfs_bytes_list):
        self.pdfs_bytes_list = pdfs_bytes_list

    def extract_text_from_pdf(self, pdf_bytes: bytes) -> str:
        """
        Extracts text from a single PDF file given its byte content.
        Returns the entire text (all pages concatenated).
        """
        pdf_file = pypdfium2.PdfDocument(pdf_bytes)
        return "\n".join(
            pdf_file.get_page(page_number).get_textpage().get_text_range()
            for page_number in range(len(pdf_file))
        )

    def get_pdf_texts(self):
        """
        Takes a list of in-memory PDFs (BytesIO objects) 
        and returns a list of extracted texts (one per PDF).
        """
        return [
            self.extract_text_from_pdf(pdf_bytes.getvalue()) 
            for pdf_bytes in self.pdfs_bytes_list
        ]

    def save_texts_to_files(self, texts, filenames, output_dir=dir_path):
        """
        Saves each extracted text into a separate .txt file.
        """
        import os
        
        if not os.path.isdir(output_dir):
            raise FileNotFoundError(f"Output directory not found: {output_dir}")    
        
        for text, name in zip(texts, filenames):
            base_name = os.path.splitext(os.path.basename(name))[0]
            txt_path = os.path.join(output_dir, f"{base_name}.txt")
            with open(txt_path, "w", encoding="utf-8") as f:
                f.write(text)
        print(f"Saved: {txt_path}")
