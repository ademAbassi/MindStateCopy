import re
import pandas as pd
from pathlib import Path
from .pdf_service import PdfService
from .docx_service import DocxService
from .txt_service import TxtService
from ai.src.agents.govflow.prompts import Prompt
from ai.src.agents.govflow.services.llm_service import llm_service

class ExtractionService:
    def __init__(self):
        self.pdf = PdfService()
        self.docx = DocxService()
        self.txt = TxtService()
        self.llm = llm_service

    def extract_text(self, file_path: str):
        
        file_path_lower = file_path.lower()
        ext = Path(file_path_lower).suffix
        if file_path.endswith(".pdf"):
        
            return self.pdf.extract(file_path)
        if file_path.endswith(".docx"):
            return self.docx.extract(file_path)
        if file_path.endswith(".txt"):
            return self.txt.extract(file_path)

        
        # =========================
        #  TABULAR DOCUMENTS (LLM)
        # =========================
        if ext in [".xlsx", ".xls"]:
            df_raw = pd.read_excel(file_path)

            # Convert full table to CSV text (pandas format)
            table_text = df_raw.to_csv(index=False)

            # LLM reads + classifies + normalizes
            prompt = Prompt.normalize_tax_table_full(table_text)
            resp = self.llm.call_llm_json(prompt)

            return {
                "file_type": (resp or {}).get("file_type", "other"),
                "rows": (resp or {}).get("rows", []),
            }

        if ext == ".csv":
            df_raw = pd.read_csv(file_path)

            table_text = df_raw.to_csv(index=False)

            prompt = Prompt.normalize_tax_table_full(table_text)
            resp = self.llm.call_llm_json(prompt)

            return {
                "file_type": (resp or {}).get("file_type", "other"),
                "rows": (resp or {}).get("rows", []),
            }

        raise ValueError("Unsupported file format", file_path)

       

    def load_table(self, file_path: str) -> pd.DataFrame:
        """
        Charge un fichier tabulaire (xlsx/xls/csv) en DataFrame.
        """
        if file_path.endswith(".xlsx") or file_path.endswith(".xls"):
            return pd.read_excel(file_path)
        if file_path.endswith(".csv"):
            return pd.read_csv(file_path)

        raise ValueError(f"Unsupported tabular format: {file_path}")
    
   