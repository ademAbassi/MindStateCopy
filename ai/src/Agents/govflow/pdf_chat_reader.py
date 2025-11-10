

import os
from langchain_core.tools import tool
from langchain_openai import ChatOpenAI
from pdfminer.high_level import extract_text
@tool
def extract_text_with_chat(path: str) -> str:
    
    try:
        txt = extract_text(path)
        txt = txt.replace("\x00", "")
        if txt and len(txt.strip()) > 50:
            return txt
    except Exception as e:
        print(f"[WARN] pdfminer extraction failed for {path}: {e}")
        
    if not os.path.exists(path):
        return f"[ERROR] File not found: {path}"

    # Initialize the chat model
    llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)

    # Read PDF bytes
    with open(path, "rb") as f:
        pdf_bytes = f.read()

    # Ask the model to interpret the file
    result = llm.invoke(
        [
            (
                "system",
                "You are a document interpreter AI. Read the attached PDF and extract all visible text, tables, and sections."
            ),
            (
                "human",
                {
                    "text": "Extract the complete textual content of this document clearly and accurately.",
                    "files": [
                        {"mime_type": "application/pdf", "data": pdf_bytes}
                    ],
                },
            ),
        ]
    )

    return result.content
