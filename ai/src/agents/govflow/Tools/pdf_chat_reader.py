


# src/agents/govflow/tools/pdf_chat_reader.py
import os
from langchain_core.tools import tool
from langchain_openai import ChatOpenAI

@tool
def extract_text_with_chat(path: str) -> str:
    """Extract text from PDF using LLM if pdfminer fails."""
    if not os.path.exists(path):
        return "[ERROR] File not found"

    llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)

    with open(path, "rb") as f:
        pdf_bytes = f.read()

    prompt = f"""
    You are a document interpreter AI.
    Read the attached PDF and extract all visible text, tables, and sections.
    Return the complete textual content as a single string.
    """

    result = llm([{
        "role": "system",
        "content": prompt
    }, {
        "role": "user",
        "content": "Here is the PDF file.",
        "attachments": [{"mime_type": "application/pdf", "data": pdf_bytes}]
    }])

    # Retourner texte pur
    return result[0].content



