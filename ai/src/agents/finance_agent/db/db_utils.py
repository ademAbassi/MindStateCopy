from datetime import datetime, timezone
import json
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.agents.finance_agent.db.models import FinancialFile, FinancialRecord, FinancialKPIReport, PDFReport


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