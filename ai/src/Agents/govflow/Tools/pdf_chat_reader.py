import os
from langchain.tools import tool
from langchain_openai import ChatOpenAI
from pdfminer.high_level import extract_text

@tool
def extract_text_with_chat(path: str) -> str:
    """
    Extract text from a PDF file.
    If pdfminer fails or text is too short, fallback to ChatOpenAI to interpret the PDF.
    """
    if not os.path.exists(path):
        return f"[ERROR] File not found: {path}"

    # Try pdfminer first
    try:
        txt = extract_text(path)
        txt = txt.replace("\x00", "").strip()
        if txt and len(txt) > 50:
            return txt
        else:
            print(f"[WARN] pdfminer extraction returned too short text for {path}")
    except Exception as e:
        print(f"[WARN] pdfminer extraction failed for {path}: {e}")

    # Fallback to ChatOpenAI
    llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)

    # Read PDF bytes
    with open(path, "rb") as f:
        pdf_bytes = f.read()

    # Prepare prompt
    prompt = f"""
                You are a document interpreter AI. 
                Read the attached PDF and extract all visible text, tables, and sections.
                Return the complete textual content of the document clearly and accurately.
                """

    # Send to LLM
    result = llm([{"role": "system", "content": prompt},
                  {"role": "user", "content": "Here is the PDF file.", 
                   "attachments": [{"mime_type": "application/pdf", "data": pdf_bytes}]}])

    return result[0].content





