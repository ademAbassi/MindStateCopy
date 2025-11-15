import json
from datetime import datetime
from io import BytesIO
from pathlib import Path
from typing import Union, Dict, Any

from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.units import inch
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

from src.agents.finance_agent.config.settings import settings
from src.agents.finance_agent.utils.logger import log


class PdfService:
    """Generate PDF KPI report using centralized settings."""

    def __init__(self):
        self.pdf_dir = settings.insight_pdf_dir  # Auto-created!

    def _build_pdf_story(self, data: Dict[str, Any], title: str) -> list:
        styles = getSampleStyleSheet()

        title_style = ParagraphStyle(
            'CustomTitle', parent=styles['Title'],
            fontSize=18, spaceAfter=30,
            textColor=colors.HexColor("#1a5276"), alignment=1
        )
        bullet_style = ParagraphStyle(
            'Bullet', parent=styles['Normal'],
            fontSize=11, leading=15, leftIndent=20, bulletIndent=10
        )
        section_style = ParagraphStyle(
            'Section', parent=styles['Heading2'],
            fontSize=14, spaceBefore=20, spaceAfter=10,
            textColor=colors.HexColor("#2c3e50")
        )

        story = []
        story.append(Paragraph(title, title_style))
        now = datetime.now().strftime('%Y-%m-%d %H:%M')
        story.append(Paragraph(f"<i>Generated: {now} (CET)</i>", bullet_style))
        story.append(Spacer(1, 0.3 * inch))

        # Key Metrics
        story.append(Paragraph("Key Financial Metrics", section_style))
        for key, value in data.items():
            if isinstance(value, (dict, list)):
                continue
            label = key.replace("_", " ").title()
            story.append(
                Paragraph(f"<bullet>•</bullet> <b>{label}:</b> <font color='#2c3e50'>{value}</font>", bullet_style)
            )

        # Top Expenses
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

        return story

    def generate_pdf_report(
        self,
        kpis_input: Union[str, Dict[str, Any]],
        title: str = "Financial KPI Report",
        filename: str = None,
        return_bytes: bool = False
    ) -> Union[str, bytes]:
        # Parse KPIs
        if isinstance(kpis_input, str):
            data = json.loads(kpis_input)
        else:
            data = kpis_input

        # Filename
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        safe_title = "".join(c if c.isalnum() else "_" for c in title)[:30]
        filename = filename or f"kpi_report_{safe_title}_{timestamp}.pdf"
        pdf_path = self.pdf_dir / filename

        # Build PDF
        buffer = BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=letter, topMargin=inch, leftMargin=inch)
        story = self._build_pdf_story(data, title)
        doc.build(story)
        pdf_bytes = buffer.getvalue()
        buffer.close()

        if return_bytes:
            return pdf_bytes

        pdf_path.write_bytes(pdf_bytes)
        log.info(f"PDF saved: {pdf_path}")
        return str(pdf_path)