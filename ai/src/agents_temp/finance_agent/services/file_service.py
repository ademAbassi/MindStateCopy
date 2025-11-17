import os
import json
from pathlib import Path
from typing import List, Dict, Any, Optional
import pandas as pd
from ai.src.clients.object.minio_storage import upload_file , download_file ,get_presigned_url 
from ai.src.agents.finance_agent.utils.logger import log
from ai.src.clients.object.minio_storage import MINIO_URL
from urllib.parse import urlparse
import requests
import tempfile

class FileService:
    """Read a financial CSV/Excel file and return a normalised payload."""

    def __init__(self):
        self.bucket = "mindstate"

    def upload_to_storage(
        self,
        file_path: str,
        object_name: str = None,
        bucket_name: str = None,
        presign: bool = True,
        expires: int = 3600
    ) -> Dict[str, Any]:
        """
        Upload file to MinIO and return its public URL.
        """
        bucket_name = bucket_name or self.bucket
        object_name = object_name or os.path.basename(file_path)
        
        # Upload the file
        upload_file(file_path, object_name=object_name, bucket_name=bucket_name)
        
        # Return presigned URL if requested
        if presign:
            file_url = get_presigned_url(object_name, expires=expires, bucket_name=bucket_name)
        else:
            file_url = f"http://{MINIO_URL}/{bucket_name}/{object_name}"


        return {
            "file_url": file_url,
            "bucket": bucket_name,
            "file_id": object_name 
        }
    
    def resolve_file(self, file: str) -> str:
        """
        If `file` is a remote URL, download it to a temp file.
        Otherwise, assume it's a local path or MinIO object already uploaded.
        Returns local file path.
        """
        if file.startswith("http://") or file.startswith("https://"):
            resp = requests.get(file)
            resp.raise_for_status()
            tmp_file = tempfile.NamedTemporaryFile(delete=False, suffix=".xlsx")
            tmp_file.write(resp.content)
            tmp_file.close()
            return tmp_file.name
        # Otherwise, assume local path
        return file
    
    def load_from_storage(
        self,
        object_name_or_url: str,
        bucket_name: str = None
    ) -> str:
        """
        Download a file from MinIO a(or return local path if already local URL) .
        Otherwise treats the input as a MinIO object.

        """
        if object_name_or_url.startswith("http://") or object_name_or_url.startswith("https://"):
            return object_name_or_url
        
        bucket_name = bucket_name or self.bucket
        import tempfile

        # Create a temporary file for download
        tmp_file = tempfile.NamedTemporaryFile(delete=False, suffix=os.path.splitext(object_name_or_url)[1])
        tmp_file.close()  # Close it so MinIO can write to it on Windows

        download_file(
            object_name=object_name_or_url,
            destination_path=tmp_file.name,
            bucket_name=bucket_name
        )    
        return tmp_file.name


    def _read_excel_or_csv(self,file_path: str | Path, sheet_name: str) -> pd.DataFrame:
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
        file_path = self.resolve_file(file_path)  # Add this to handle URLs
        df = self._read_excel_or_csv(file_path, sheet_name)

        # Normalise column names 
        df.columns = [
            str(c).strip().lower().replace(" ", "_").replace("-", "_") for c in df.columns
        ]

        # Replace various "null" representations
        df = df.replace(
            {pd.NA: None, "": None, "N/A": None, "null": None, "NULL": None}
        )

        # Build payload 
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
    
    def initialize_agent(self, file: str, session_id: str = "default_finance_session") :
        from ai.src.agents.finance_agent.services.agent import FinanceBotAgent

        # Resolve local path from URL or MinIO object
        local_file_path = self.resolve_file(file)

        # Initialize agent with the local file path
        agent = FinanceBotAgent(file=local_file_path, session_id=session_id)

        # Optional: log for debugging
        log.info(f"Initialized FinanceBotAgent with file: {local_file_path} and session: {session_id}")
        return agent
    
file_service = FileService()
