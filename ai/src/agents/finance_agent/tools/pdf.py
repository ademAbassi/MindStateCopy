import json
import os
from datetime import datetime
from io import BytesIO
from typing import Union, Dict, Any

from pydantic import BaseModel, Field, validator
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.units import inch
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

from langchain_core.tools import StructuredTool

from ai.src.agents.finance_agent.config.settings import settings
from ai.src.agents.finance_agent.utils.logger import log
from ai.src.clients.object.minio_storage import upload_file as minio_upload_file
from ai.src.clients.object.minio_storage import get_presigned_url, MINIO_BUCKET


class GeneratePdfKpiReportInput(BaseModel):
    """Input schema for generating a financial KPI PDF report."""

    kpis_input: Union[str, Dict[str, Any]] = Field(
        description="Financial KPIs data. Can be a JSON string (output from calculate_financial_kpis tool) "
                    "or a Python dictionary containing the KPI results."
    )

    title: str = Field(
        default="Financial KPI Report",
        description="Main title of the PDF report (e.g., 'Q4 2025 Financial Summary')"
    )

    filename: str = Field(
        default=None,
        description="Optional custom filename (without extension). If not provided, auto-generated with timestamp."
    )

    @validator("kpis_input")
    def validate_kpis_input(cls, v):
        if isinstance(v, str):
            try:
                data = json.loads(v)
                if not isinstance(data, dict):
                    raise ValueError("JSON must represent a dictionary of KPIs")
                return data
            except json.JSONDecodeError as e:
                raise ValueError(f"Invalid JSON string for KPIs: {e}")
        elif isinstance(v, dict):
            return v
        else:
            raise ValueError("kpis_input must be JSON string or dict")


def generate_pdf_kpi_report_func(
    kpis_input: Union[str, Dict[str, Any]],
    title: str = "Financial KPI Report",
    filename: str = None
) -> str:
    """Generate a professional PDF report from financial KPIs and store it in MinIO. Returns a downloadable URL."""
    try:
        log.info(f"Generating PDF KPI report: {title}")

        # Parse KPIs
        data = json.loads(kpis_input) if isinstance(kpis_input, str) else kpis_input

        # Build filename
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        safe_title = "".join(c if c.isalnum() or c in (" ", "_", "-") else "_" for c in title)[:40]
        filename = filename or f"kpi_report_{safe_title}_{timestamp}.pdf".replace(" ", "_")

        # Build PDF in memory
        buffer = BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=letter, topMargin=inch, leftMargin=inch, rightMargin=inch, bottomMargin=inch)
        styles = getSampleStyleSheet()

        # Custom styles
        title_style = ParagraphStyle(
            'CustomTitle', parent=styles['Title'],
            fontSize=20, spaceAfter=30, alignment=1,
            textColor=colors.HexColor("#1a5276")
        )
        section_style = ParagraphStyle(
            'Section', parent=styles['Heading2'],
            fontSize=14, spaceBefore=20, spaceAfter=12,
            textColor=colors.HexColor("#2c3e50")
        )
        bullet_style = ParagraphStyle(
            'Bullet', parent=styles['Normal'],
            fontSize=11, leading=16, leftIndent=25, bulletIndent=10
        )

        story = []
        story.append(Paragraph(title, title_style))
        now = datetime.now().strftime('%Y-%m-%d %H:%M')
        story.append(Paragraph(f"<i>Generated on: {now} (CET)</i>", bullet_style))
        story.append(Spacer(1, 0.4 * inch))

        # Key Metrics Section
        story.append(Paragraph("Key Financial Metrics", section_style))
        for key, value in data.items():
            if isinstance(value, (dict, list)) or value is None:
                continue
            label = key.replace("_", " ").replace("%", " (%)").title()
            if "percent" in key.lower():
                value_str = f"{value}%"
            elif isinstance(value, (int, float)):
                value_str = f"{value:,.2f}"
            else:
                value_str = str(value)
            story.append(Paragraph(f"<bullet>•</bullet> <b>{label}:</b> {value_str}", bullet_style))

        # Top 5 Expense Categories
        if data.get("top_5_expense_categories"):
            story.append(Spacer(1, 0.3 * inch))
            story.append(Paragraph("Top 5 Expense Categories", section_style))
            for cat, amt in data["top_5_expense_categories"].items():
                story.append(Paragraph(f"<bullet>•</bullet> <b>{cat}:</b> {amt:,.2f}", bullet_style))

        # Revenue by Account
        if data.get("revenue_by_account"):
            story.append(Spacer(1, 0.3 * inch))
            story.append(Paragraph("Revenue by Account", section_style))
            for acc, amt in data["revenue_by_account"].items():
                story.append(Paragraph(f"<bullet>•</bullet> <b>{acc}:</b> {amt:,.2f}", bullet_style))

        # Final notes
        story.append(Spacer(1, 0.5 * inch))
        story.append(Paragraph("<i>Report generated automatically by Finance Agent</i>", bullet_style))

        # Build PDF
        doc.build(story)
        pdf_bytes = buffer.getvalue()
        buffer.close()

        # Upload to MinIO
        temp_path = settings.insight_pdf_dir / filename
        os.makedirs(settings.insight_pdf_dir, exist_ok=True)
        temp_path.write_bytes(pdf_bytes)

        minio_url = minio_upload_file(
            file_path=str(temp_path),
            object_name=filename,
            bucket_name=MINIO_BUCKET
        )

        # Generate presigned URL (1 hour expiry)
        download_url = get_presigned_url(
            object_name=filename,
            bucket_name=MINIO_BUCKET,
            expires=3600
        )

        # Clean up local temp file
        try:
            os.unlink(temp_path)
        except Exception:
            pass

        log.info(f"PDF KPI report generated and uploaded: {download_url}")

        return f"Financial KPI report generated successfully!\nTitle: {title}\nDownload link (valid 1 hour): {download_url}"

    except Exception as e:
        log.exception(f"Failed to generate PDF KPI report: {e}")
        return f"Error generating PDF report: {str(e)}"


generate_pdf_kpi_report_tool = StructuredTool.from_function(
    name="generate_pdf_kpi_report",
    description=(
        "Generate a beautifully formatted PDF report from financial KPIs (output of calculate_financial_kpis tool). "
        "The report includes key metrics, top expenses, revenue breakdown, and is automatically saved to MinIO. "
        "Returns a secure, time-limited download link. Use this after KPIs are calculated and before presenting results to the user."
    ),
    func=generate_pdf_kpi_report_func,
    args_schema=GeneratePdfKpiReportInput
)