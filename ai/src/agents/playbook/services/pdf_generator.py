"""Playbook AI — Professional PDF generator for playbooks."""

import io
import re
from datetime import datetime

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.lib.enums import TA_LEFT, TA_CENTER, TA_JUSTIFY
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
    HRFlowable, PageBreak, ListFlowable, ListItem,
)


# ── Brand colors ───────────────────────────────────────────────
PRIMARY = colors.HexColor("#7C3AED")
PRIMARY_LIGHT = colors.HexColor("#EDE9FE")
DARK = colors.HexColor("#1E1B4B")
GRAY = colors.HexColor("#6B7280")
LIGHT_BG = colors.HexColor("#F9FAFB")
ACCENT = colors.HexColor("#A855F7")
SUCCESS = colors.HexColor("#10B981")
WARNING = colors.HexColor("#F59E0B")


def _build_styles():
    """Create all paragraph styles for the playbook PDF."""
    ss = getSampleStyleSheet()

    styles = {
        "cover_title": ParagraphStyle(
            "cover_title", parent=ss["Title"],
            fontSize=32, leading=38, textColor=DARK,
            fontName="Helvetica-Bold", alignment=TA_CENTER,
            spaceAfter=12,
        ),
        "cover_subtitle": ParagraphStyle(
            "cover_subtitle", parent=ss["Normal"],
            fontSize=14, leading=20, textColor=GRAY,
            fontName="Helvetica", alignment=TA_CENTER,
            spaceAfter=6,
        ),
        "cover_meta": ParagraphStyle(
            "cover_meta", parent=ss["Normal"],
            fontSize=10, leading=14, textColor=GRAY,
            fontName="Helvetica", alignment=TA_CENTER,
        ),
        "section_title": ParagraphStyle(
            "section_title", parent=ss["Heading1"],
            fontSize=20, leading=26, textColor=PRIMARY,
            fontName="Helvetica-Bold", spaceBefore=24, spaceAfter=10,
            borderPadding=(0, 0, 4, 0),
        ),
        "subsection_title": ParagraphStyle(
            "subsection_title", parent=ss["Heading2"],
            fontSize=14, leading=18, textColor=DARK,
            fontName="Helvetica-Bold", spaceBefore=16, spaceAfter=6,
        ),
        "body": ParagraphStyle(
            "body", parent=ss["Normal"],
            fontSize=10, leading=15, textColor=colors.HexColor("#374151"),
            fontName="Helvetica", alignment=TA_JUSTIFY,
            spaceAfter=6,
        ),
        "body_bold": ParagraphStyle(
            "body_bold", parent=ss["Normal"],
            fontSize=10, leading=15, textColor=DARK,
            fontName="Helvetica-Bold", spaceAfter=4,
        ),
        "bullet": ParagraphStyle(
            "bullet", parent=ss["Normal"],
            fontSize=10, leading=14, textColor=colors.HexColor("#374151"),
            fontName="Helvetica", leftIndent=20, spaceAfter=3,
        ),
        "checklist": ParagraphStyle(
            "checklist", parent=ss["Normal"],
            fontSize=10, leading=14, textColor=colors.HexColor("#374151"),
            fontName="Helvetica", leftIndent=24, spaceAfter=3,
        ),
        "kpi_label": ParagraphStyle(
            "kpi_label", parent=ss["Normal"],
            fontSize=9, leading=12, textColor=GRAY,
            fontName="Helvetica",
        ),
        "kpi_value": ParagraphStyle(
            "kpi_value", parent=ss["Normal"],
            fontSize=16, leading=20, textColor=PRIMARY,
            fontName="Helvetica-Bold",
        ),
        "footer": ParagraphStyle(
            "footer", parent=ss["Normal"],
            fontSize=8, leading=10, textColor=GRAY,
            fontName="Helvetica", alignment=TA_CENTER,
        ),
    }
    return styles


def _header_footer(canvas, doc, title: str):
    """Draw header and footer on each page."""
    canvas.saveState()
    w, h = A4

    # Header line
    canvas.setStrokeColor(PRIMARY)
    canvas.setLineWidth(2)
    canvas.line(20 * mm, h - 15 * mm, w - 20 * mm, h - 15 * mm)

    # Header text
    canvas.setFont("Helvetica-Bold", 8)
    canvas.setFillColor(PRIMARY)
    canvas.drawString(20 * mm, h - 13 * mm, "PLAYBOOK AI")

    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(GRAY)
    canvas.drawRightString(w - 20 * mm, h - 13 * mm, title[:60])

    # Footer
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(GRAY)
    canvas.drawCentredString(w / 2, 10 * mm, f"Page {doc.page}")

    canvas.setFont("Helvetica", 7)
    canvas.drawString(20 * mm, 10 * mm, f"Généré par MindState AI — Playbook AI")
    canvas.drawRightString(w - 20 * mm, 10 * mm, datetime.now().strftime("%d/%m/%Y"))

    canvas.restoreState()


def _parse_markdown_to_flowables(content: str, styles: dict) -> list:
    """Convert markdown-ish content to reportlab flowables."""
    flowables = []
    lines = content.split("\n")
    i = 0

    while i < len(lines):
        line = lines[i].rstrip()

        # Skip empty lines
        if not line.strip():
            flowables.append(Spacer(1, 4))
            i += 1
            continue

        # Section title (##)
        if line.startswith("## "):
            text = line[3:].strip()
            flowables.append(Spacer(1, 8))
            flowables.append(HRFlowable(
                width="100%", thickness=1, color=PRIMARY_LIGHT,
                spaceAfter=6, spaceBefore=2
            ))
            flowables.append(Paragraph(text, styles["section_title"]))
            i += 1
            continue

        # Subsection title (###)
        if line.startswith("### "):
            text = line[4:].strip()
            flowables.append(Paragraph(text, styles["subsection_title"]))
            i += 1
            continue

        # Bold line (**)
        if line.startswith("**") and line.endswith("**"):
            text = line[2:-2]
            flowables.append(Paragraph(text, styles["body_bold"]))
            i += 1
            continue

        # Checklist (- [ ] or - [x])
        if re.match(r"^\s*-\s*\[[ x]\]\s*", line):
            text = re.sub(r"^\s*-\s*\[[ x]\]\s*", "", line)
            checked = "[x]" in line
            prefix = "✅ " if checked else "☐ "
            flowables.append(Paragraph(f"{prefix}{text}", styles["checklist"]))
            i += 1
            continue

        # Bullet point (- or *)
        if re.match(r"^\s*[-*]\s+", line):
            text = re.sub(r"^\s*[-*]\s+", "", line)
            # Handle inline bold
            text = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", text)
            flowables.append(Paragraph(f"• {text}", styles["bullet"]))
            i += 1
            continue

        # Numbered list
        if re.match(r"^\s*\d+\.\s+", line):
            text = re.sub(r"^\s*\d+\.\s+", "", line)
            num = re.match(r"^\s*(\d+)\.", line).group(1)
            text = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", text)
            flowables.append(Paragraph(f"<b>{num}.</b> {text}", styles["bullet"]))
            i += 1
            continue

        # Table (| ... | ... |)
        if line.startswith("|") and "|" in line[1:]:
            table_rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                row_line = lines[i].strip()
                # Skip separator line (|---|---|)
                if re.match(r"^\|[\s\-:]+\|", row_line):
                    i += 1
                    continue
                cells = [c.strip() for c in row_line.split("|")[1:-1]]
                table_rows.append(cells)
                i += 1

            if table_rows:
                # Determine column widths
                n_cols = max(len(r) for r in table_rows)
                col_w = (A4[0] - 40 * mm) / max(n_cols, 1)

                t_data = []
                for row in table_rows:
                    while len(row) < n_cols:
                        row.append("")
                    t_data.append([Paragraph(c, styles["body"]) for c in row])

                t = Table(t_data, colWidths=[col_w] * n_cols)
                t_style = [
                    ("BACKGROUND", (0, 0), (-1, 0), PRIMARY),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, 0), 9),
                    ("BOTTOMPADDING", (0, 0), (-1, 0), 8),
                    ("TOPPADDING", (0, 0), (-1, 0), 8),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#E5E7EB")),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT_BG]),
                    ("TOPPADDING", (0, 1), (-1, -1), 6),
                    ("BOTTOMPADDING", (0, 1), (-1, -1), 6),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ]
                t.setStyle(TableStyle(t_style))
                flowables.append(Spacer(1, 6))
                flowables.append(t)
                flowables.append(Spacer(1, 6))
            continue

        # Regular paragraph
        text = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", line)
        flowables.append(Paragraph(text, styles["body"]))
        i += 1

    return flowables


def generate_playbook_pdf(
    title: str,
    category: str,
    content: str,
    company_name: str | None = None,
    author: str | None = None,
) -> bytes:
    """Generate a professional playbook PDF from markdown content.

    Returns PDF bytes.
    """
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4,
        topMargin=22 * mm, bottomMargin=18 * mm,
        leftMargin=20 * mm, rightMargin=20 * mm,
    )

    styles = _build_styles()
    story = []

    # ── Cover page ─────────────────────────────────────────────
    story.append(Spacer(1, 60 * mm))

    # Category badge
    story.append(Paragraph(
        f'<font color="{PRIMARY.hexval()}">{category.upper()}</font>',
        styles["cover_meta"]
    ))
    story.append(Spacer(1, 8))

    # Title
    story.append(Paragraph(title, styles["cover_title"]))
    story.append(Spacer(1, 12))

    # Subtitle
    story.append(HRFlowable(
        width="40%", thickness=2, color=PRIMARY,
        spaceAfter=12, spaceBefore=0, hAlign="CENTER"
    ))

    meta_parts = []
    if company_name:
        meta_parts.append(company_name)
    if author:
        meta_parts.append(f"Par {author}")
    meta_parts.append(datetime.now().strftime("%d %B %Y"))
    story.append(Paragraph(" — ".join(meta_parts), styles["cover_meta"]))

    story.append(Spacer(1, 20))
    story.append(Paragraph(
        "Généré par <b>MindState AI — Playbook AI</b>",
        styles["cover_meta"]
    ))

    story.append(PageBreak())

    # ── Content pages ──────────────────────────────────────────
    content_flowables = _parse_markdown_to_flowables(content, styles)
    story.extend(content_flowables)

    # ── Build ──────────────────────────────────────────────────
    doc.build(
        story,
        onFirstPage=lambda c, d: None,
        onLaterPages=lambda c, d: _header_footer(c, d, title),
    )
    return buf.getvalue()
