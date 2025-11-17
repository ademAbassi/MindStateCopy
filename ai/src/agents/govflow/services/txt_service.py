import os
# from langchain_core.tools import tool

class TxtService:
    def extract(self, path: str) -> str:
            """
            Extract text from a TXT file.
            """
            if not os.path.exists(path):
                return f"[ERROR] File not found: {path}"
            
            try:
                with open(path, "r", encoding="utf-8") as f:
                    content = f.read()
                return content.strip()
            except Exception as e:
                return f"[ERROR] Failed to read text file {path}: {e}"
