import os
import json
from pathlib import Path
from typing import List, Dict, Any, Optional
from uuid import uuid4
import pandas as pd
from ai.src.clients.object.minio_storage import upload_file , download_file ,get_presigned_url 
from ai.src.agents.finance_agent.utils.logger import log
from ai.src.clients.object.minio_storage import MINIO_URL
from urllib.parse import urlparse
import requests
import tempfile
import pdfplumber
import pandas as pd
from pathlib import Path
import os
import json
from typing import List, Dict, Any
import logging

log = logging.getLogger(__name__)

class FileService:
    """Read a financial CSV/Excel file and return a normalised payload."""

    def __init__(self ):
        self.bucket = "mindstate"
        self.active_sessions = {}
        self.current_session_id: str = None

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
    
    def initialize_agent(self, file_id: str, session_id: str = None) :
        """
        Crée ou récupère un agent pour une session.
        Charge automatiquement le fichier depuis MinIO.
        """
        from ai.src.agents.finance_agent.services.agent import FinanceBotAgent
        session_id = session_id or str(uuid4())

        # Crée l'agent avec le chemin local
        agent = FinanceBotAgent(file_id=file_id, session_id=session_id)

        # Stocke en mémoire
        self.active_sessions[session_id] = agent
        self.current_session_id = session_id

        log.info(f"Agent initialized → session_id={session_id}, file_id={file_id}")
        return agent
    
    def get_agent(self, session_id: str) :
        agent = self.active_sessions.get(session_id)
        if not agent:
            raise ValueError(f"No active session: {session_id}")
        return agent
    
    def set_current_session(self, session_id: str):
        self.current_session_id = session_id

    def get_current_session(self) -> str:
        if not self.current_session_id:
            raise ValueError("No active session")
        return self.current_session_id
    
    
file_service = FileService()
