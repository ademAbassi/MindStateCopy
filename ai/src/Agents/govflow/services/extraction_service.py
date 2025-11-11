from ai.src.Agents.govflow.tools.docx_reader import extract_text_from_docx
from ai.src.Agents.govflow.tools.txt_reader import extract_text_from_txt
from ai.src.Agents.govflow.tools.ocr_utils import extract_text_from_pdf
from ai.src.Agents.govflow.tools.pdf_chat_reader import extract_text_with_chat

def extract_document_text(file_path: str):
    """Extracts text from different document formats"""
    if file_path.endswith(".pdf"):
        text = extract_text_from_pdf(file_path)
        if not text or len(text.strip()) < 50:
            text = extract_text_with_chat(file_path)
        return text
    elif file_path.endswith(".docx"):
        return extract_text_from_docx(file_path)
    elif file_path.endswith(".txt"):
        return extract_text_from_txt(file_path)
    else:
        raise ValueError("Unsupported file format.")
