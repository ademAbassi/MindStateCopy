import os
import json
from pathlib import Path
from typing import List, Dict, Any, Optional
from uuid import uuid4
import uuid
import pandas as pd
from ai.src.agents.finance_agent.db.models import FinancialFile, FinancialRecord,FinancialKPIReport
from ai.src.clients.object.minio_storage import upload_file , download_file ,get_presigned_url 
from ai.src.agents.finance_agent.utils.logger import log
from ai.src.clients.object.minio_storage import MINIO_URL
from urllib.parse import urlparse
import requests
import tempfile
import pandas as pd
from pathlib import Path
import os
import json
from typing import List, Dict, Any
import logging
from sqlalchemy.orm import Session
from ai.src.data.db import get_db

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
    
    

    def save_file_db(self, db: Session, file_bytes: bytes,filename: str,processed_json: str,sheet_name: str = "Sheet1"
    ) -> int:
        """
    Saves financial file to Postgres financial_files table with processed metadata.
    
    Returns: financial_files.id
        """
    
        # Parse processed_json to extract metadata
        processed_data = json.loads(processed_json)
    
    # Extract metadata for FinancialFile
        file_entry = FinancialFile(
        filename=filename,
        sheet_name=sheet_name,
        total_rows=processed_data.get("total_rows", 0),
        columns=processed_data.get("columns_found", []),
        # content_bytes stored as binary (add this column if needed)
        # content_bytes=file_bytes
        )
    
        db.add(file_entry)
        db.commit()
        db.refresh(file_entry)
    
    # 2. Save individual records to financial_records table
        records = processed_data.get("data", [])
        for record_data in records:
            record_entry = FinancialRecord(
            transaction_date=record_data.get("date"),
            description=record_data.get("description", ""),
            amount=record_data.get("amount"),
            currency=record_data.get("currency", "USD"),
            category=record_data.get("category", ""),
            account=record_data.get("account", ""),
            file_id=file_entry.id
            )
            db.add(record_entry)
    
        db.commit()
    
        log.info(f"File saved to DB: {filename} (ID: {file_entry.id}, {len(records)} records)")
        return file_entry.id

    def load_file_db(self, db: Session, file_id: int) -> Dict[str, Any]:
        """
    Loads financial file from Postgres with all related records and KPIs.
    
    Returns: {
        "file": FinancialFile info,
        "records": List of FinancialRecord,
        "kpis": List of FinancialKPIReport (if exists)
    }
        """
    # Get file with related records
        file_record = db.query(FinancialFile).filter(FinancialFile.id == file_id).first()
        if not file_record:
            raise FileNotFoundError(f"Financial file with ID {file_id} not found in database.")
    
    # Get all records for this file
        records = db.query(FinancialRecord).filter(FinancialRecord.file_id == file_id).all()
    
    # Get KPI reports for this file
        kpi_reports = db.query(FinancialKPIReport).filter(FinancialKPIReport.file_id == file_id).all()
    
    # Convert to dictionaries
        file_dict = {
        "id": file_record.id,
        "filename": file_record.filename,
        "sheet_name": file_record.sheet_name,
        "total_rows": file_record.total_rows,
        "columns": file_record.columns,
        "uploaded_at": file_record.uploaded_at
    }
    
        records_list = [{
        "id": r.id,
        "transaction_date": r.transaction_date.isoformat() if r.transaction_date else None,
        "description": r.description,
        "amount": r.amount,
        "currency": r.currency,
        "category": r.category,
        "account": r.account
        } for r in records]
    
        kpis_list = [{
        "id": k.id,
        "kpis_json": k.kpis_json,
        "calculation_date": k.calculation_date.isoformat() if k.calculation_date else None
        } for k in kpi_reports]
    
        return {
        "file": file_dict,
        "records": records_list,
        "kpis": kpis_list
        }

    def load_file_records_only(self, db: Session, file_id: int) -> List[Dict[str, Any]]:
        """
    Load only financial records for processing (optimized for agent).
        """
        records = db.query(FinancialRecord).filter(FinancialRecord.file_id == file_id).all()
        return [{
        "id": r.id,
        "transaction_date": r.transaction_date.isoformat() if r.transaction_date else None,
        "description": r.description,
        "amount": r.amount,
        "currency": r.currency,
        "category": r.category,
        "account": r.account
        } for r in records]
    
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

        amount_cols = [
        col for col in df.columns 
        if any(keyword in col for keyword in [
            'amount', 'value', 'price', 'montant', 'valeur', 'prix', 
            'total', 'balance', 'debit', 'credit', 'solde', 'facture'
        ])
        ]
        desc_cols = [
        col for col in df.columns 
        if any(keyword in col for keyword in [
            'desc', 'note', 'detail', 'description', 'libelle', 
            'comment', 'remark', 'particulars', 'operation'
        ])
    ]

    # 🔥 STEP 3: Find CATEGORY columns (OPTIONAL)
        category_cols = [
        col for col in df.columns 
        if any(keyword in col for keyword in [
            'category', 'type', 'categorie', 'nature', 'account', 'compte'
        ])
        ]
        if amount_cols:
            df = df.rename(columns={amount_cols[0]: 'amount'})
            log.info(f"✅ Amount column detected: {amount_cols[0]} → 'amount'")
    
        if desc_cols:
            df = df.rename(columns={desc_cols[0]: 'description'})
            log.info(f"✅ Description column detected: {desc_cols[0]} → 'description'")
    
        if category_cols:
            df = df.rename(columns={category_cols[0]: 'category'})
            log.info(f"✅ Category column detected: {category_cols[0]} → 'category'")

        required_cols = ['amount']

        
        # Add amount column if completely missing
        if 'amount' not in df.columns:
            log.warning("⚠️ No amount column found - creating placeholder")
            df['amount'] = 0.0

    # Add optional columns with defaults
        optional_cols = ['description', 'category']
        for col in optional_cols:
            if col not in df.columns:
                df[col] = col.title()  # Default: "Description", "Category"

        

    
        
        # Replace various "null" representations
        df = df.replace(
            {pd.NA: None, "": None, "N/A": None, "null": None, "NULL": None}
        )
        df['amount'] = pd.to_numeric(df['amount'], errors='coerce')
    
    # Remove rows with null amounts (invalid transactions)
        initial_rows = len(df)
        df = df.dropna(subset=['amount'])
        valid_rows = len(df)
    
        if valid_rows == 0:
            raise ValueError("No valid transactions found (all amounts are null/empty)")
        

        # Build payload 
        payload: Dict[str, Any] = {
            "file": os.path.basename(file_path),
            "sheet": sheet_name,
            "total_rows": len(df),
            "columns_found": list(df.columns),
            "inferred_columns": {
            "category_cols": category_cols,
            "amount_cols": amount_cols,
            "desc_cols": desc_cols
            },
            "financial_summary": {
            "total_positive": float(df[df['amount'] > 0]['amount'].sum()),
            "total_negative": float(df[df['amount'] < 0]['amount'].sum()),
            "total_transactions": valid_rows,
            "net_total": float(df['amount'].sum())
            },

            "data": df.to_dict(orient="records"),
        }

        if return_records_only:
                log.info(
                f"Processed {payload['total_rows']} rows from {payload['file']} "
                f"(sheet: {payload['sheet']})"
                )
                return payload["data"]

        json_output = json.dumps(payload, indent=2, ensure_ascii=False, default=str)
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
