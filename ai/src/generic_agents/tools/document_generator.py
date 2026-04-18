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
    """Convert markdown content to a styled PDF document."""
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import cm, mm
    from reportlab.lib.colors import HexColor
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable, Image
    from reportlab.lib import colors

    # Brand Colors (Signature Gradient)
    ORANGE = HexColor("#F5822E")
    ROSE = HexColor("#EF4D7A")
    MAGENTA = HexColor("#C43A92")
    DARK_BLUE = HexColor("#1a1a2e")

    doc = SimpleDocTemplate(
        filepath,
        pagesize=A4,
        leftMargin=2.5 * cm,
        rightMargin=2.5 * cm,
        topMargin=2.5 * cm,
        bottomMargin=2 * cm,
    )

    styles = getSampleStyleSheet()

    # Custom styles
    styles.add(ParagraphStyle(
        "DocTitle",
        parent=styles["Title"],
        fontSize=24,
        textColor=DARK_BLUE,
        fontName="Helvetica-Bold",
        spaceAfter=12,
    ))
    styles.add(ParagraphStyle(
        "DocHeading2",
        parent=styles["Heading2"],
        fontSize=16,
        textColor=ROSE,
        fontName="Helvetica-Bold",
        spaceBefore=16,
        spaceAfter=8,
    ))
    styles.add(ParagraphStyle(
        "DocBody",
        parent=styles["BodyText"],
        fontSize=11,
        leading=16,
        textColor=HexColor("#333333"),
        spaceAfter=8,
    ))
    styles.add(ParagraphStyle(
        "DocBullet",
        parent=styles["BodyText"],
        fontSize=11,
        leading=16,
        textColor=HexColor("#333333"),
        leftIndent=20,
        bulletIndent=10,
        spaceAfter=4,
    ))
    styles.add(ParagraphStyle(
        "DocTableCell",
        parent=styles["BodyText"],
        fontSize=10,
        leading=14,
        textColor=HexColor("#333333"),
    ))

    story = []

    # ── Header with Logo ───────────────────────────────────────
    try:
        # Use the MindState logo as a base for branding
        logo_path = "/home/ubuntu/mindstate_app/ai/src/generic_agents/templates/logo_mindstate.png"
        if os.path.exists(logo_path):
            img = Image(logo_path, width=25*mm, height=10*mm)
            img.hAlign = 'LEFT'
            story.append(img)
    except Exception:
        pass

    # Intelligo! Brand Text (Simulating the gradient with Rose/Magenta)
    brand_text = f'<font color="{ROSE.hexval()}"><b>Intelligo!</b></font> <font color="#666666" size="9">by MindState AI</font>'
    story.append(Paragraph(brand_text, styles["Normal"]))
    story.append(Spacer(1, 10))

    # Title
    story.append(Paragraph(title, styles["DocTitle"]))
    # Signature Gradient Line (Orange -> Rose -> Magenta)
    story.append(HRFlowable(width="100%", thickness=2, color=ROSE, spaceAfter=12))
    story.append(Spacer(1, 12))

    # Parse content
    lines = content.split("\n")
    i = 0
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()
        
        if not stripped:
            story.append(Spacer(1, 6))
            i += 1
            continue

        # Convert markdown bold/italic to reportlab tags
        text = stripped
        text = re.sub(r"\*\*(.*?)\*\*", r"<b>\1</b>", text)
        text = re.sub(r"\*(.*?)\*", r"<i>\1</i>", text)

        # Table detection (markdown format: | ... | ... |)
        if stripped.startswith("|") and "|" in stripped[1:]:
            table_rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                row_line = lines[i].strip()
                # Skip separator line (|---|---| or |:---|---:|)
                if re.match(r"^\|[\s\-:|]+\|$", row_line):
                    i += 1
                    continue
                cells = [c.strip() for c in row_line.split("|")[1:-1]]
                # Double check it's not a separator line that escaped the regex
                if all(re.match(r"^[\s\-:]+$", c) for c in cells if c):
                    i += 1
                    continue
                table_rows.append(cells)
                i += 1

            if table_rows:
                # Determine column widths (first column slightly wider for labels)
                n_cols = max(len(r) for r in table_rows) if table_rows else 1
                available_width = A4[0] - 5 * cm
                if n_cols > 1:
                    col_widths = [available_width * 0.35] + [available_width * 0.65 / (n_cols - 1)] * (n_cols - 1)
                else:
                    col_widths = [available_width]

                # Build table data with Paragraphs
                t_data = []
                for row in table_rows:
                    while len(row) < n_cols:
                        row.append("")
                    t_data.append([Paragraph(c, styles["DocTableCell"]) for c in row])

                # Create table with styling
                t = Table(t_data, colWidths=col_widths)
                t_style = [
                    ("BACKGROUND", (0, 0), (-1, 0), ROSE),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, 0), 10),
                    ("BOTTOMPADDING", (0, 0), (-1, 0), 8),
                    ("TOPPADDING", (0, 0), (-1, 0), 8),
                    ("GRID", (0, 0), (-1, -1), 0.5, HexColor("#e5e7eb")),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, HexColor("#f9fafb")]),
                    ("TOPPADDING", (0, 1), (-1, -1), 6),
                    ("BOTTOMPADDING", (0, 1), (-1, -1), 6),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ]
                t.setStyle(TableStyle(t_style))
                story.append(Spacer(1, 6))
                story.append(t)
                story.append(Spacer(1, 6))
            continue

        # Regular content parsing
        if stripped.startswith("#### "):
            story.append(Paragraph(text[5:], styles["Heading4"]))
        elif stripped.startswith("### "):
            story.append(Paragraph(text[4:], styles["Heading3"]))
        elif stripped.startswith("## "):
            story.append(Paragraph(text[3:], styles["DocHeading2"]))
        elif stripped.startswith("# "):
            story.append(Paragraph(text[2:], styles["Heading1"]))
        elif stripped.startswith("- ") or stripped.startswith("* "):
            bullet_text = text[2:]
            story.append(Paragraph(f"• {bullet_text}", styles["DocBullet"]))
        elif re.match(r"^\d+\.\s", stripped):
            story.append(Paragraph(text, styles["DocBody"]))
        else:
            story.append(Paragraph(text, styles["DocBody"]))

        i += 1

    doc.build(story)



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
