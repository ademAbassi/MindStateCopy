# ai/src/agents/finance_agent/services/file_service.py
from datetime import datetime
import os
import json
from pathlib import Path
from typing import List, Dict, Any
import pandas as pd
import numpy as np  # Added for type checking
import requests
import tempfile
from sqlalchemy.orm import Session

from ..db.models import FinancialFile, FinancialRecord, FinancialKPIReport
from ..utils.logger import log
from ai.src.clients.object.minio_storage import upload_file, download_file, get_presigned_url, MINIO_URL


class FileService:
    """Read a financial CSV/Excel file and return a normalised payload."""

    def __init__(self):
        self.bucket = "mindstate"

    def convert_to_native_types(self, obj: Any) -> Any:
        """
        Recursively convert NumPy/Pandas types to native Python types for JSON serialization.
        """
        if isinstance(obj, (np.integer, np.int64, np.int32)):
            return int(obj)
        elif isinstance(obj, (np.floating, np.float64, np.float32)):
            return float(obj)
        elif isinstance(obj, np.ndarray):
            return obj.tolist()
        elif isinstance(obj, (pd.Timestamp, datetime)):
            return obj.isoformat()
        elif pd.isna(obj):  # Handles np.nan, pd.NA, None
            return None
        elif isinstance(obj, dict):
            return {k: self.convert_to_native_types(v) for k, v in obj.items()}
        elif isinstance(obj, list):
            return [self.convert_to_native_types(i) for i in obj]
        return obj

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

    def save_file_db(self, db: Session, file_bytes: bytes, filename: str, processed_json: str,
                     sheet_name: str = "Sheet1"
                     ) -> int:
        """
    Saves financial file to Postgres financial_files table with processed metadata.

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

    def _read_excel_or_csv(self, file_path: str | Path, sheet_name: str) -> pd.DataFrame:
        file_path = Path(file_path)
        if not file_path.exists():
            raise FileNotFoundError(f"File not found: {file_path}")

        # Try Excel first (openpyxl) -> But only if extension is .xlsx/.xls
        if str(file_path).lower().endswith(('.xlsx', '.xls')):
            try:
                xl = pd.ExcelFile(file_path, engine="openpyxl")
                
                # If sheet name not specified or not found, use first sheet
                target_sheet = sheet_name
                if sheet_name not in xl.sheet_names:
                    target_sheet = xl.sheet_names[0]
                    log.warning(f"Sheet '{sheet_name}' not found. Using first sheet: '{target_sheet}'")
                
                return pd.read_excel(file_path, sheet_name=target_sheet, engine="openpyxl")
            except Exception as e:
                log.warning(f"Failed to read as Excel: {e}. Trying CSV...")
        
        # Fallback to CSV with smarter parsing
        try:
            # 1. Try auto-detection with python engine (handles , and ; often)
            try:
                df = pd.read_csv(file_path, sep=None, engine='python')
                if len(df.columns) > 1:
                    return df
            except Exception:
                pass # Continue to explicit attempts

            # 2. Try explicit semicolon (common in Europe)
            try:
                df = pd.read_csv(file_path, sep=';')
                if len(df.columns) > 1:
                    return df
            except Exception:
                pass

            # 3. Try explicit comma
            try:
                df = pd.read_csv(file_path, sep=',')
                if len(df.columns) > 1:
                    return df
            except Exception:
                pass

            # 4. Try tab
            return pd.read_csv(file_path, sep='\t')
            
        except Exception as e:
            # If all fails, try default read_csv as last resort (or re-raise)
            try:
                return pd.read_csv(file_path)
            except Exception:
                raise ValueError(f"Could not read file as Excel or CSV. Error: {str(e)}")

    def process_financial_file(
            self,
            file_path: str,
            sheet_name: str = "Sheet1",
            return_records_only: bool = False,
            detected_columns: Dict[str, Any] = None,
    ) -> str | List[Dict[str, Any]]:
        """
        Process financial file with optional LLM-detected column hints.
        
        Args:
            file_path: Path to file
            sheet_name: Excel sheet name
            return_records_only: Return only records list
            detected_columns: LLM-detected column mapping from file_validator
        """

        file_path = self.resolve_file(file_path)
        df = self._read_excel_or_csv(file_path, sheet_name)

        # Fix: Remove duplicate columns if any to prevents ambiguity errors
        if len(df.columns) != len(set(df.columns)):
            log.warning("Duplicate columns found. Keeping first occurrence.")
            df = df.loc[:, ~df.columns.duplicated()]

        log.info(f"📊 Original columns: {list(df.columns)}")
        
        # Initialize column trackers to avoid UnboundLocalError
        date_cols = []
        amount_cols = []
        category_cols = []
        desc_cols = []

        # Use LLM-detected columns if provided
        if detected_columns:
            log.info("🤖 Using LLM-detected column mapping")
            column_mapping = {}
            
            # Map date columns
            date_cols = detected_columns.get('date_columns', [])
            if date_cols and date_cols[0] in df.columns:
                column_mapping[date_cols[0]] = 'transaction_date'
                log.info(f"✅ Date column: {date_cols[0]} → transaction_date")
            
            # Map amount columns
            amount_cols = detected_columns.get('amount_columns', [])
            if amount_cols:
                for col in amount_cols:
                    if col in df.columns and pd.api.types.is_numeric_dtype(df[col]):
                        column_mapping[col] = 'amount'
                        log.info(f"✅ Amount column: {col} → amount")
                        break
            
            # Map category columns
            category_cols = detected_columns.get('category_columns', [])
            if category_cols and category_cols[0] in df.columns:
                column_mapping[category_cols[0]] = 'category'
                log.info(f"✅ Category column: {category_cols[0]} → category")
            
            # Rename columns based on LLM detection
            df = df.rename(columns=column_mapping)
        else:
            # Fallback: normalize column names
            df.columns = [
                str(c).strip().lower().replace(" ", "_").replace("-", "_") for c in df.columns
            ]

        # Ensure required columns exist
        if 'transaction_date' not in df.columns:
            # Try to find date column
            date_cols = [
                col for col in df.columns
                if any(keyword in str(col).lower() for keyword in [
                    'date', 'transaction_date', 'posting_date', 'value_date',
                    'datetime', 'timestamp', 'time', 'jour', 'fecha'
                ])
            ]
            
            if date_cols:
                df = df.rename(columns={date_cols[0]: 'transaction_date'})
                log.info(f"✅ Date column detected: {date_cols[0]} → 'transaction_date'")
            else:
                log.warning("⚠️ No date column found - using current date as placeholder")
                df['transaction_date'] = pd.Timestamp.now()
        
        # Parse dates
        if 'transaction_date' in df.columns:
            df['transaction_date'] = pd.to_datetime(df['transaction_date'], errors='coerce')

        # Find AMOUNT columns if not already mapped
        if 'amount' not in df.columns:
            amount_cols = [
                col for col in df.columns
                if any(keyword in str(col).lower() for keyword in [
                    'amount', 'value', 'price', 'montant', 'valeur', 'prix',
                    'total', 'balance', 'debit', 'credit', 'solde', 'facture', 'sales', 'revenue'
                ])
            ]
            if amount_cols:
                df = df.rename(columns={amount_cols[0]: 'amount'})
                log.info(f"✅ Amount column detected: {amount_cols[0]} → 'amount'")
            else:
                # Try to find any numeric column
                numeric_cols = df.select_dtypes(include=['number']).columns.tolist()
                if numeric_cols:
                    df = df.rename(columns={numeric_cols[0]: 'amount'})
                    log.info(f"✅ Amount column detected (numeric): {numeric_cols[0]} → 'amount'")
                else:
                    raise ValueError("❌ No amount/value column found in file. Cannot process financial data without monetary values.")

        # Find DESCRIPTION columns
        if 'description' not in df.columns:
            desc_cols = [
                col for col in df.columns
                if any(keyword in str(col).lower() for keyword in [
                    'desc', 'note', 'detail', 'description', 'libelle',
                    'comment', 'remark', 'particulars', 'operation', 'product'
                ])
            ]
            if desc_cols:
                df = df.rename(columns={desc_cols[0]: 'description'})
                log.info(f"✅ Description column detected: {desc_cols[0]} → 'description'")
            else:
                df['description'] = 'No description'

        # Find CATEGORY columns
        if 'category' not in df.columns:
            category_cols = [
                col for col in df.columns
                if any(keyword in str(col).lower() for keyword in [
                    'category', 'type', 'categorie', 'nature', 'account', 'compte', 'segment'
                ])
            ]
            if category_cols:
                df = df.rename(columns={category_cols[0]: 'category'})
                log.info(f"✅ Category column detected: {category_cols[0]} → 'category'")
            else:
                df['category'] = 'Uncategorized'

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

        # FIX 2: Convert pandas/numpy types to native Python types for JSON serialization
        import numpy as np
        
        # Replace inf/-inf with None (JSON compliant)
        df = df.replace([np.inf, -np.inf], None)
        
        # Replace NaN with None
        df = df.where(pd.notnull(df), None)
        
        # Select final columns - KEEP ALL columns by default or restrict if needed
        # Ensuring we keep at least the mapped ones, but let's keep all from DataFrame
        log.info(f"Preparing records from columns: {df.columns.tolist()}")
        
        records = df.to_dict("records")
        
        # Apply recursive type conversion for JSON safety
        records = self.convert_to_native_types(records)

        # Build payload with converted values
        total_positive = df[df['amount'] > 0]['amount'].sum()
        total_negative = df[df['amount'] < 0]['amount'].sum()
        net_total = df['amount'].sum()

        payload: Dict[str, Any] = {
            "file": os.path.basename(file_path),
            "sheet": sheet_name,
            "total_rows": int(len(df)),  # Convert to native int
            "columns_found": list(df.columns),
            "inferred_columns": {
                "date_cols": date_cols,
                "category_cols": category_cols,
                "amount_cols": amount_cols,
                "desc_cols": desc_cols
            },
            "financial_summary": {
                "total_positive": self.convert_to_native_types(total_positive),
                "total_negative": self.convert_to_native_types(total_negative),
                "total_transactions": int(valid_rows),
                "net_total": self.convert_to_native_types(net_total)
            },
            "data": records,  # Use converted records
        }

        if return_records_only:
            log.info(
                f"Processed {payload['total_rows']} rows from {payload['file']} "
                f"(sheet: {payload['sheet']})"
            )
            return payload["data"]

        # FIX 2: Use default=str as fallback for any remaining non-serializable types
        json_output = json.dumps(payload, indent=2, ensure_ascii=False, default=str)
        log.info(
            f"Successfully read {payload['total_rows']} rows from {payload['file']} "
            f"(sheet: {payload['sheet']})"
        )

        return json_output


file_service = FileService()