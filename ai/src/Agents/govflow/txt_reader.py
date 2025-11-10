

from langchain_core.tools import tool

@tool
def extract_text_from_txt(path: str) -> str:
   
    try:
        with open(path, "r", encoding="utf-8") as f:
            content = f.read()
        return content
    except Exception as e:
        return f"[ERROR] Failed to read text file {path}: {e}"
