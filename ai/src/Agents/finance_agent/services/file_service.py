import os
import json
from pathlib import Path
from typing import List, Dict, Any, Optional

import pandas as pd

from src.agents.finance_agent.utils.logger import log


class FileService:
    """Read a financial CSV/Excel file and return a normalised payload."""

    def __init__(self):
        pass

    @staticmethod
    def _read_excel_or_csv(file_path: str | Path, sheet_name: str) -> pd.DataFrame:
        file_path = Path(file_path)
        if not file_path.exists():
            raise FileNotFoundError(f"File not found: {file_path}")

        # Try Excel first (openpyxl)
        try:
            xl = pd.ExcelFile(file_path, engine="openpyxl")
            if sheet_name not in xl.sheet_names:
                raise ValueError(f"Sheet '{sheet_name}' not found in {file_path}")
            return pd.read_excel(file_path, sheet_name=sheet_name, engine="openpyxl")
        except Exception:
            # Fallback to CSV
            return pd.read_csv(file_path)

    def process_financial_file(
        self,
        file_path: str,
        sheet_name: str = "Sheet1",
        return_records_only: bool = False,
    ) -> str | List[Dict[str, Any]]:
        """
        Read, normalise and return the file content.

        Parameters
        ----------
        file_path : str
            Absolute or relative path to the CSV/Excel file.
        sheet_name : str, default "Sheet1"
            Sheet to read when the file is an Excel workbook.
        return_records_only : bool, default False
            If True → return only ``List[dict]`` (the rows).
            If False → return a JSON string with full payload (file, sheet, totals, …).

        Returns
        -------
        str | List[dict]
            JSON string (default) or list of row-dicts.
        """
        df = self._read_excel_or_csv(file_path, sheet_name)

        # ---- Normalise column names ------------------------------------------------
        df.columns = [
            str(c).strip().lower().replace(" ", "_").replace("-", "_") for c in df.columns
        ]

        # ---- Replace various "null" representations --------------------------------
        df = df.replace(
            {pd.NA: None, "": None, "N/A": None, "null": None, "NULL": None}
        )

        # ---- Build payload ---------------------------------------------------------
        payload: Dict[str, Any] = {
            "file": os.path.basename(file_path),
            "sheet": sheet_name,
            "total_rows": len(df),
            "columns_found": list(df.columns),
            "data": df.to_dict(orient="records"),
        }

        if return_records_only:
            log.info(
                f"Processed {payload['total_rows']} rows from {payload['file']} "
                f"(sheet: {payload['sheet']})"
            )
            return payload["data"]

        json_output = json.dumps(
            payload, indent=2, ensure_ascii=False, default=str
        )
        log.info(
            f"Successfully read {payload['total_rows']} rows from {payload['file']} "
            f"(sheet: {payload['sheet']})"
        )
        return json_output