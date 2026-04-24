# ai/src/generic_agents/tools/document_generator.py
"""
LangChain tool that generates Word (.docx) and PDF files from content.
The agent calls this tool when the user asks to create a document/file.
"""
import os
import uuid
import re
from typing import Optional
from pydantic import BaseModel, Field
from langchain_core.tools import StructuredTool

from ..utils.logger import log

# Directory to store generated files (inside container)
GENERATED_FILES_DIR = os.environ.get("GENERATED_FILES_DIR", "/tmp/generated_docs")
os.makedirs(GENERATED_FILES_DIR, exist_ok=True)


class DocumentInput(BaseModel):
    title: str = Field(..., description="Document title")
    content: str = Field(
        ...,
        description=(
            "Full document content in Markdown format. "
            "Use # for headings, ## for subheadings, **bold**, *italic*, "
            "- for bullet lists, 1. for numbered lists, and regular paragraphs. "
            "Write the COMPLETE document content — do not abbreviate or summarize."
        ),
    )
    format: str = Field(
        "docx",
        description="Output format: 'docx' for Word document, 'pdf' for PDF document.",
    )
    language: str = Field(
        "fr",
        description="Document language code (fr, en, ar, etc.) — used for metadata",
    )


def _markdown_to_docx(title: str, content: str, filepath: str):
    """Convert markdown content to a styled Word document."""
    from docx import Document
    from docx.shared import Pt, Inches, RGBColor
    from docx.enum.text import WD_ALIGN_PARAGRAPH

    doc = Document()

    # Set default font
    style = doc.styles["Normal"]
    font = style.font
    font.name = "Calibri"
    font.size = Pt(11)
    font.color.rgb = RGBColor(0x33, 0x33, 0x33)

    # Add title
    title_para = doc.add_heading(title, level=0)
    title_para.alignment = WD_ALIGN_PARAGRAPH.LEFT

    # Add a subtle separator
    doc.add_paragraph("─" * 50)

    # Parse markdown content line by line
    lines = content.split("\n")
    i = 0
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        # Empty line
        if not stripped:
            i += 1
            continue

        # Headings
        if stripped.startswith("#### "):
            doc.add_heading(stripped[5:], level=4)
        elif stripped.startswith("### "):
            doc.add_heading(stripped[4:], level=3)
        elif stripped.startswith("## "):
            doc.add_heading(stripped[3:], level=2)
        elif stripped.startswith("# "):
            doc.add_heading(stripped[2:], level=1)

        # Bullet lists
        elif stripped.startswith("- ") or stripped.startswith("* "):
            text = stripped[2:]
            para = doc.add_paragraph(style="List Bullet")
            _add_formatted_text(para, text)

        # Numbered lists
        elif re.match(r"^\d+\.\s", stripped):
            text = re.sub(r"^\d+\.\s", "", stripped)
            para = doc.add_paragraph(style="List Number")
            _add_formatted_text(para, text)

        # Table (markdown format)
        elif "|" in stripped and stripped.startswith("|"):
            table_lines = []
            while i < len(lines) and "|" in lines[i].strip():
                table_lines.append(lines[i].strip())
                i += 1
            i -= 1  # Will be incremented at end of loop
            _add_table(doc, table_lines)

        # Regular paragraph
        else:
            para = doc.add_paragraph()
            _add_formatted_text(para, stripped)

        i += 1

    doc.save(filepath)


def _add_formatted_text(paragraph, text: str):
    """Add text with bold/italic markdown formatting to a paragraph."""
    # Split by **bold** and *italic* markers
    parts = re.split(r"(\*\*.*?\*\*|\*.*?\*)", text)
    for part in parts:
        if part.startswith("**") and part.endswith("**"):
            run = paragraph.add_run(part[2:-2])
            run.bold = True
        elif part.startswith("*") and part.endswith("*"):
            run = paragraph.add_run(part[1:-1])
            run.italic = True
        else:
            paragraph.add_run(part)


def _add_table(doc, table_lines: list):
    """Parse markdown table lines and add a Word table."""
    # Filter out separator lines (|---|---|)
    data_lines = [l for l in table_lines if not re.match(r"^\|[\s\-:|]+\|$", l)]
    if not data_lines:
        return

    rows = []
    for line in data_lines:
        cells = [c.strip() for c in line.strip("|").split("|")]
        rows.append(cells)

    if not rows:
        return

    num_cols = len(rows[0])
    table = doc.add_table(rows=len(rows), cols=num_cols, style="Table Grid")

    for r_idx, row_data in enumerate(rows):
        for c_idx, cell_text in enumerate(row_data):
            if c_idx < num_cols:
                cell = table.rows[r_idx].cells[c_idx]
                cell.text = cell_text
                # Bold header row
                if r_idx == 0:
                    for paragraph in cell.paragraphs:
                        for run in paragraph.runs:
                            run.bold = True


def _markdown_to_pdf(title: str, content: str, filepath: str):
    """Convert markdown content to a styled PDF — Intelligo / MindState AI brand
    (aligned with the Salle des Marchés visual grammar)."""
    from pathlib import Path
    from datetime import datetime
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import cm, mm
    from reportlab.lib.colors import HexColor
    from reportlab.lib.enums import TA_LEFT
    from reportlab.platypus import (
        SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable, Image,
    )
    from reportlab.lib import colors

    # ── Brand palette (identique au template `discussion_report_template.html`
    #    et à Salle des Marchés — gradient orange → rose MindState)
    ORANGE = HexColor("#F5822E")
    PINK = HexColor("#C43A92")
    TEXT_DARK = HexColor("#1C1C1E")
    TEXT_MUTED = HexColor("#8C8C8C")
    BORDER_LIGHT = HexColor("#E5E5E5")
    BG_SUBTLE = HexColor("#FAFAFA")

    PAGE_W, PAGE_H = A4

    # Décor de page : bande gradient orange→rose en haut + footer confidentiel
    def _decorate(canv, doc_):
        canv.saveState()

        # Bande gradient haute (3 mm, orange → rose) — simulée en rectangles
        band_h = 3 * mm
        steps = 120
        step_w = PAGE_W / steps
        r0, g0, b0 = 0xF5 / 255.0, 0x82 / 255.0, 0x2E / 255.0  # orange
        r1, g1, b1 = 0xC4 / 255.0, 0x3A / 255.0, 0x92 / 255.0  # pink
        for k in range(steps):
            t = k / (steps - 1)
            canv.setFillColorRGB(
                (1 - t) * r0 + t * r1,
                (1 - t) * g0 + t * g1,
                (1 - t) * b0 + t * b1,
            )
            canv.rect(k * step_w, PAGE_H - band_h, step_w + 0.5, band_h, stroke=0, fill=1)

        # Footer : hairline + texte confidentiel + pagination
        footer_y = 12 * mm
        canv.setStrokeColor(BORDER_LIGHT)
        canv.setLineWidth(0.3)
        canv.line(2.0 * cm, footer_y + 4 * mm, PAGE_W - 2.0 * cm, footer_y + 4 * mm)
        canv.setFillColor(TEXT_MUTED)
        canv.setFont("Helvetica", 8)
        canv.drawString(2.0 * cm, footer_y, "Intelligo \u00b7 Document \u2014 Confidentiel")
        canv.drawRightString(PAGE_W - 2.0 * cm, footer_y, f"Page {doc_.page}")

        canv.restoreState()

    doc = SimpleDocTemplate(
        filepath,
        pagesize=A4,
        leftMargin=2.0 * cm,
        rightMargin=2.0 * cm,
        topMargin=2.2 * cm,
        bottomMargin=2.2 * cm,
    )

    base = getSampleStyleSheet()

    brand_eyebrow = ParagraphStyle(
        "MSBrandEyebrow", parent=base["Normal"],
        fontSize=9, textColor=TEXT_MUTED, fontName="Helvetica", spaceAfter=2,
    )
    doc_title = ParagraphStyle(
        "MSDocTitle", parent=base["Title"],
        fontSize=22, textColor=TEXT_DARK, fontName="Helvetica-Bold",
        alignment=TA_LEFT, leading=26, spaceAfter=2,
    )
    doc_subtitle = ParagraphStyle(
        "MSDocSubtitle", parent=base["Normal"],
        fontSize=9.5, textColor=TEXT_MUTED, fontName="Helvetica", spaceAfter=10,
    )
    doc_h1 = ParagraphStyle(
        "MSDocH1", parent=base["Heading1"],
        fontSize=14, textColor=PINK, fontName="Helvetica-Bold",
        spaceBefore=16, spaceAfter=4,
    )
    doc_h2 = ParagraphStyle(
        "MSDocH2", parent=base["Heading2"],
        fontSize=12, textColor=PINK, fontName="Helvetica-Bold",
        spaceBefore=14, spaceAfter=4,
    )
    doc_h3 = ParagraphStyle(
        "MSDocH3", parent=base["Heading3"],
        fontSize=11, textColor=TEXT_DARK, fontName="Helvetica-Bold",
        spaceBefore=10, spaceAfter=3,
    )
    doc_h4 = ParagraphStyle(
        "MSDocH4", parent=base["Heading4"],
        fontSize=10.5, textColor=TEXT_DARK, fontName="Helvetica-Bold",
        spaceBefore=8, spaceAfter=2,
    )
    doc_body = ParagraphStyle(
        "MSDocBody", parent=base["BodyText"],
        fontSize=10.5, leading=15, textColor=TEXT_DARK, spaceAfter=6,
    )
    doc_bullet = ParagraphStyle(
        "MSDocBullet", parent=base["BodyText"],
        fontSize=10.5, leading=15, textColor=TEXT_DARK,
        leftIndent=16, bulletIndent=6, spaceAfter=3,
    )
    doc_table_cell = ParagraphStyle(
        "MSDocTableCell", parent=base["BodyText"],
        fontSize=9.5, leading=13, textColor=TEXT_DARK,
    )

    story = []

    # ── En-tête : logo MindState + ligne de marque
    logo_path = Path(__file__).resolve().parent.parent / "templates" / "logo_mindstate.png"
    if logo_path.exists():
        try:
            img = Image(str(logo_path), width=24 * mm, height=9 * mm)
            img.hAlign = "LEFT"
            story.append(img)
            story.append(Spacer(1, 4))
        except Exception:
            pass

    brand_line = (
        f'<font color="{PINK.hexval()}"><b>Intelligo!</b></font> '
        f'<font color="{TEXT_MUTED.hexval()}" size="9"> \u00b7 by MindState AI</font>'
    )
    story.append(Paragraph(brand_line, brand_eyebrow))
    story.append(Spacer(1, 8))

    # ── Bloc titre + date
    story.append(Paragraph(title, doc_title))
    today = datetime.now().strftime("%d/%m/%Y")
    story.append(Paragraph(f"Document g\u00e9n\u00e9r\u00e9 le {today}", doc_subtitle))
    # Hairline rose sous le titre (signature MindState)
    story.append(HRFlowable(width="100%", thickness=0.6, color=PINK, spaceBefore=0, spaceAfter=12))

    def _strip_emphasis(s: str) -> str:
        """Retire les marqueurs **bold** / *italic* — utilisé pour les titres
        de section (déjà rendus en gras visuellement)."""
        s = re.sub(r"\*\*(.*?)\*\*", r"\1", s)
        s = re.sub(r"\*(.*?)\*", r"\1", s)
        return s

    def _emit_section_title(text: str, style: ParagraphStyle):
        story.append(Paragraph(text, style))
        # Soulignement rose pâle — rappel du style Salle des Marchés
        story.append(HRFlowable(
            width="100%", thickness=0.4, color=PINK,
            spaceBefore=0, spaceAfter=6,
        ))

    # ── Parsing markdown
    lines = content.split("\n")
    i = 0
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        if not stripped:
            story.append(Spacer(1, 4))
            i += 1
            continue

        # Markdown bold/italic → ReportLab inline tags (pour body / bullets / cellules)
        text = stripped
        text = re.sub(r"\*\*(.*?)\*\*", r"<b>\1</b>", text)
        text = re.sub(r"\*(.*?)\*", r"<i>\1</i>", text)

        # Tables (format markdown : | ... | ... |)
        if stripped.startswith("|") and "|" in stripped[1:]:
            table_rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                row_line = lines[i].strip()
                if re.match(r"^\|[\s\-:|]+\|$", row_line):
                    i += 1
                    continue
                cells = [c.strip() for c in row_line.split("|")[1:-1]]
                if all(re.match(r"^[\s\-:]+$", c) for c in cells if c):
                    i += 1
                    continue
                table_rows.append(cells)
                i += 1

            if table_rows:
                n_cols = max(len(r) for r in table_rows) if table_rows else 1
                available_width = A4[0] - 4 * cm  # marges L/R 2 cm
                if n_cols > 1:
                    col_widths = (
                        [available_width * 0.32]
                        + [available_width * 0.68 / (n_cols - 1)] * (n_cols - 1)
                    )
                else:
                    col_widths = [available_width]

                t_data = []
                for row in table_rows:
                    while len(row) < n_cols:
                        row.append("")
                    t_data.append([Paragraph(c, doc_table_cell) for c in row])

                t = Table(t_data, colWidths=col_widths, repeatRows=1)
                t.setStyle(TableStyle([
                    # En-tête : fond rose MindState
                    ("BACKGROUND", (0, 0), (-1, 0), PINK),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, 0), 9.5),
                    ("TOPPADDING", (0, 0), (-1, 0), 8),
                    ("BOTTOMPADDING", (0, 0), (-1, 0), 8),
                    # Corps : alternance subtile
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, BG_SUBTLE]),
                    ("FONTSIZE", (0, 1), (-1, -1), 9.5),
                    ("TOPPADDING", (0, 1), (-1, -1), 6),
                    ("BOTTOMPADDING", (0, 1), (-1, -1), 6),
                    # Global
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("LINEBELOW", (0, 0), (-1, -1), 0.3, BORDER_LIGHT),
                    ("BOX", (0, 0), (-1, -1), 0.3, BORDER_LIGHT),
                ]))
                story.append(Spacer(1, 6))
                story.append(t)
                story.append(Spacer(1, 8))
            continue

        # Titres & paragraphes
        if stripped.startswith("#### "):
            story.append(Paragraph(text[5:], doc_h4))
        elif stripped.startswith("### "):
            story.append(Paragraph(text[4:], doc_h3))
        elif stripped.startswith("## "):
            _emit_section_title(_strip_emphasis(stripped[3:]).upper(), doc_h2)
        elif stripped.startswith("# "):
            _emit_section_title(_strip_emphasis(stripped[2:]).upper(), doc_h1)
        elif stripped.startswith("- ") or stripped.startswith("* "):
            story.append(Paragraph(f"\u2022 {text[2:]}", doc_bullet))
        elif re.match(r"^\d+\.\s", stripped):
            story.append(Paragraph(text, doc_body))
        else:
            story.append(Paragraph(text, doc_body))

        i += 1

    doc.build(story, onFirstPage=_decorate, onLaterPages=_decorate)



def _generate_document(title: str, content: str, format: str = "docx", language: str = "fr") -> str:
    """Generate a document file and return a download link."""
    file_id = str(uuid.uuid4())[:12]
    safe_title = re.sub(r"[^\w\s-]", "", title).strip().replace(" ", "_")[:50]
    extension = format.lower()
    if extension not in ("docx", "pdf"):
        extension = "docx"

    filename = f"{safe_title}_{file_id}.{extension}"
    filepath = os.path.join(GENERATED_FILES_DIR, filename)

    try:
        if extension == "docx":
            _markdown_to_docx(title, content, filepath)
        else:
            _markdown_to_pdf(title, content, filepath)

        log.info(f"[DOC_GENERATOR] Created {extension}: {filepath} ({os.path.getsize(filepath)} bytes)")

        # Return a special marker the frontend can parse
        download_url = f"/ai/documents/download/{filename}"
        return (
            f"Document créé avec succès !\n\n"
            f"**{title}** ({extension.upper()})\n\n"
            f"[Télécharger le document]({download_url})"
        )
    except Exception as e:
        log.error(f"[DOC_GENERATOR] Error creating {extension}: {e}")
        return f"Erreur lors de la création du document : {str(e)}"


# Create the LangChain tool
document_generator_tool = StructuredTool.from_function(
    func=_generate_document,
    name="generate_document",
    description=(
        "Generate a Word (.docx) or PDF file that the user can download. "
        "Use this tool when the user asks to create, generate, or write a document, "
        "report, letter, CV, contract, memo, article, or any file they want to download. "
        "IMPORTANT: Write the FULL content in the 'content' field — do not summarize or abbreviate. "
        "The content should be in Markdown format."
    ),
    args_schema=DocumentInput,
)
