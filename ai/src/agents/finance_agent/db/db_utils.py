# ai/src/agents/finance_agent/db/db_utils.py
from datetime import datetime, timezone
import json

from ai.src.data.db import get_db
from ..db.models import FinancialFile, FinancialRecord, FinancialKPIReport, PDFReport


def save_financial_file(filename: str, sheet_name: str = "Sheet1", total_rows: int = None, columns: list = None):
    """Save financial file metadata using shared DB session."""
    with next(get_db()) as db:
        file = FinancialFile(
            filename=filename,
            sheet_name=sheet_name,
            total_rows=total_rows,
            columns=json.dumps(columns) if columns else None,
            uploaded_at=datetime.now(timezone.utc)
        )
        db.add(file)
        db.commit()
        db.refresh(file)
        return file.id


def save_financial_records(file_id: int, records_data: list[dict]):
    """Save multiple financial records for a file."""
    with next(get_db()) as db:
        records = []
        for data in records_data:
            record = FinancialRecord(
                transaction_date=data.get("transaction_date"),
                description=data.get("description"),
                amount=data.get("amount"),
                currency=data.get("currency"),
                category=data.get("category"),
                account=data.get("account"),
                file_id=file_id,
                created_at=datetime.now(timezone.utc)
            )
            records.append(record)
        db.add_all(records)
        db.commit()
        print(f"{len(records)} records saved for file {file_id}")


def save_kpi_report(file_id: int, kpis: dict, calculation_date: datetime = None):
    """Save KPI report for a financial file."""
    with next(get_db()) as db:
        report = FinancialKPIReport(
            file_id=file_id,
            kpis_json=json.dumps(kpis),
            calculation_date=calculation_date or datetime.now(timezone.utc),
            created_at=datetime.now(timezone.utc)
        )
        db.add(report)
        db.commit()
        db.refresh(report)
        print(f"KPI report saved for file {file_id}")
        return report.id


def save_pdf_report(kpi_report_id: int, path: str):
    """Save PDF report linked to a KPI report."""
    with next(get_db()) as db:
        pdf = PDFReport(
            kpi_report_id=kpi_report_id,
            path=path,
            generated_at=datetime.now(timezone.utc)
        )
        db.add(pdf)
        db.commit()
        db.refresh(pdf)
        print(f"PDF report saved for KPI report {kpi_report_id}")
        return pdf.id


def get_financial_file(file_id: int):
    """Retrieve a financial file by ID."""
    with next(get_db()) as db:
        return db.get(FinancialFile, file_id)


def get_financial_records(file_id: int):
    """Retrieve all records for a financial file."""
    with next(get_db()) as db:
        return (
            db.query(FinancialRecord)
            .filter(FinancialRecord.file_id == file_id)
            .all()
        )


def get_kpi_report(file_id: int):
    """Retrieve the KPI report for a financial file (assuming one per file; adjust if multiple)."""
    with next(get_db()) as db:
        return (
            db.query(FinancialKPIReport)
            .filter(FinancialKPIReport.file_id == file_id)
            .first()
        )


def get_pdf_report(kpi_report_id: int):
    """Retrieve the PDF report linked to a KPI report."""
    with next(get_db()) as db:
        return (
            db.query(PDFReport)
            .filter(PDFReport.kpi_report_id == kpi_report_id)
            .first()
        )


def get_all_financial_files():
    """Retrieve all stored financial files."""
    with next(get_db()) as db:
        files = db.query(FinancialFile).all()
        return files


def get_table_schema() -> dict:
    """
    Get the schema information for the financial_records table.
    
    Returns:
        Dictionary with table name and column information
    """
    from sqlalchemy import inspect
    from .models import FinancialRecord
    
    inspector = inspect(FinancialRecord)
    columns = []
    
    for column in inspector.columns:
        col_info = {
            "name": column.name,
            "type": str(column.type),
            "nullable": column.nullable,
            "primary_key": column.primary_key
        }
        columns.append(col_info)
    
    schema_info = {
        "table_name": "financial_records",
        "columns": columns,
        "description": "Stores individual financial transaction records"
    }
    
    return schema_info


def execute_custom_query(sql_query: str, file_id: int) -> dict:
    """
    Execute a custom SQL query against financial records with safety checks.
    
    Args:
        sql_query: Safe SELECT query to execute
        file_id: File ID for additional safety validation
        
    Returns:
        Query results as a dictionary or list of dictionaries
        
    Raises:
        ValueError: If query is unsafe or execution fails
    """
    from sqlalchemy import text
    
    # Additional safety check: ensure file_id is in the query
    if f"file_id = {file_id}" not in sql_query and f"file_id={file_id}" not in sql_query:
        raise ValueError("Query must filter by file_id")
    
    with next(get_db()) as db:
        try:
            result = db.execute(text(sql_query))
            
            # Convert result to list of dicts
            columns = result.keys()
            rows = result.fetchall()
            
            if not rows:
                return {"message": "No data found for this query", "row_count": 0}
            
            # If single row with single column, return the value directly
            if len(rows) == 1 and len(columns) == 1:
                return {"value": rows[0][0], "row_count": 1}
            
            # If single row with multiple columns, return as dict
            if len(rows) == 1:
                return {columns[i]: rows[0][i] for i in range(len(columns))}
            
            # Multiple rows: return as list of dicts
            result_list = []
            for row in rows:
                result_list.append({columns[i]: row[i] for i in range(len(columns))})
            
            return {"data": result_list, "row_count": len(result_list)}
            
        except Exception as e:
            raise ValueError(f"Query execution failed: {str(e)}")


def save_custom_kpi_result(
    file_id: int,
    kpi_description: str,
    result: dict,
    sql_query: str
) -> int:
    """
    Save a custom KPI calculation result.
    
    Args:
        file_id: Financial file ID
        kpi_description: Natural language description of the KPI
        result: Calculation result
        sql_query: SQL query used
        
    Returns:
        ID of the saved custom KPI record
    """
    from .models import CustomKPIResult
    
    with next(get_db()) as db:
        custom_kpi = CustomKPIResult(
            file_id=file_id,
            kpi_description=kpi_description,
            result_json=json.dumps(result),
            sql_query=sql_query,
            calculated_at=datetime.now(timezone.utc)
        )
        db.add(custom_kpi)
        db.commit()
        db.refresh(custom_kpi)
        return custom_kpi.id