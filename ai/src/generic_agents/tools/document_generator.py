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
        description="Output format: 'docx' for Word document, 'pdf' for PDF document, 'pptx' for PowerPoint presentation. For pptx, separate slides with '---' on its own line. Each slide should have a # heading as the slide title followed by bullet points.",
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
    from reportlab.lib.units import cm
    from reportlab.lib.colors import HexColor
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable
    from reportlab.lib import colors

    doc = SimpleDocTemplate(
        filepath,
        pagesize=A4,
        leftMargin=2.5 * cm,
        rightMargin=2.5 * cm,
        topMargin=2 * cm,
        bottomMargin=2 * cm,
    )

    styles = getSampleStyleSheet()

    # Custom styles
    styles.add(ParagraphStyle(
        "DocTitle",
        parent=styles["Title"],
        fontSize=22,
        textColor=HexColor("#1a1a2e"),
        spaceAfter=12,
    ))
    styles.add(ParagraphStyle(
        "DocHeading2",
        parent=styles["Heading2"],
        fontSize=14,
        textColor=HexColor("#16213e"),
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

    story = []

    # Title
    story.append(Paragraph(title, styles["DocTitle"]))
    story.append(HRFlowable(width="100%", thickness=1, color=HexColor("#7c3aed")))
    story.append(Spacer(1, 12))

    # Parse content
    lines = content.split("\n")
    for line in lines:
        stripped = line.strip()
        if not stripped:
            story.append(Spacer(1, 6))
            continue

        # Convert markdown bold/italic to reportlab tags
        text = stripped
        text = re.sub(r"\*\*(.*?)\*\*", r"<b>\1</b>", text)
        text = re.sub(r"\*(.*?)\*", r"<i>\1</i>", text)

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

    doc.build(story)


def _markdown_to_pptx(title: str, content: str, filepath: str):
    """Convert markdown content to a styled PowerPoint presentation.

    Slides are separated by '---' on its own line.
    Each slide: # heading = slide title, bullet points = content.
    """
    from pptx import Presentation
    from pptx.util import Inches, Pt, Emu
    from pptx.dml.color import RGBColor
    from pptx.enum.text import PP_ALIGN, MSO_ANCHOR

    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)

    # Color palette
    BG_DARK = RGBColor(0x0F, 0x0A, 0x1E)
    ACCENT = RGBColor(0x7C, 0x3A, 0xED)
    TEXT_WHITE = RGBColor(0xFF, 0xFF, 0xFF)
    TEXT_LIGHT = RGBColor(0xCC, 0xCC, 0xDD)
    ACCENT_LIGHT = RGBColor(0xA7, 0x8B, 0xFA)

    def _set_slide_bg(slide, color):
        bg = slide.background
        fill = bg.fill
        fill.solid()
        fill.fore_color.rgb = color

    def _add_accent_bar(slide):
        """Add a purple accent bar at the top."""
        from pptx.util import Inches, Emu
        shape = slide.shapes.add_shape(
            1,  # MSO_SHAPE.RECTANGLE
            Inches(0), Inches(0),
            prs.slide_width, Emu(72000),  # thin bar
        )
        shape.fill.solid()
        shape.fill.fore_color.rgb = ACCENT
        shape.line.fill.background()

    # ── Title Slide ──
    slide = prs.slides.add_slide(prs.slide_layouts[6])  # Blank layout
    _set_slide_bg(slide, BG_DARK)
    _add_accent_bar(slide)

    # Title text
    txBox = slide.shapes.add_textbox(Inches(1.5), Inches(2.2), Inches(10), Inches(2))
    tf = txBox.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = title
    p.font.size = Pt(44)
    p.font.bold = True
    p.font.color.rgb = TEXT_WHITE
    p.alignment = PP_ALIGN.LEFT

    # Subtitle
    p2 = tf.add_paragraph()
    p2.text = "Intelligo! by MindState AI"
    p2.font.size = Pt(18)
    p2.font.color.rgb = ACCENT_LIGHT
    p2.alignment = PP_ALIGN.LEFT

    # ── Content Slides ──
    slides_raw = content.split("\n---\n") if "\n---\n" in content else content.split("\n---")
    # Also try splitting just by --- on its own line
    if len(slides_raw) == 1:
        slides_raw = re.split(r"\n-{3,}\n", content)

    for slide_md in slides_raw:
        lines = slide_md.strip().split("\n")
        if not lines:
            continue

        slide = prs.slides.add_slide(prs.slide_layouts[6])  # Blank
        _set_slide_bg(slide, BG_DARK)
        _add_accent_bar(slide)

        # Extract slide title (first # heading)
        slide_title = ""
        body_lines = []
        for line in lines:
            stripped = line.strip()
            if not slide_title and stripped.startswith("# "):
                slide_title = re.sub(r"^#+\s*", "", stripped)
            elif stripped.startswith("## ") or stripped.startswith("### "):
                body_lines.append(("subtitle", re.sub(r"^#+\s*", "", stripped)))
            elif stripped.startswith("- ") or stripped.startswith("* "):
                body_lines.append(("bullet", stripped[2:]))
            elif re.match(r"^\d+\.\s", stripped):
                body_lines.append(("bullet", stripped))
            elif stripped:
                body_lines.append(("text", stripped))

        if not slide_title and body_lines:
            # Use first text as title if no heading
            slide_title = body_lines[0][1]
            body_lines = body_lines[1:]

        # Slide title
        txTitle = slide.shapes.add_textbox(Inches(0.8), Inches(0.8), Inches(11), Inches(1.2))
        tf_title = txTitle.text_frame
        tf_title.word_wrap = True
        p = tf_title.paragraphs[0]
        p.text = slide_title
        p.font.size = Pt(32)
        p.font.bold = True
        p.font.color.rgb = TEXT_WHITE

        # Slide body
        txBody = slide.shapes.add_textbox(Inches(0.8), Inches(2.2), Inches(11), Inches(4.5))
        tf_body = txBody.text_frame
        tf_body.word_wrap = True

        first = True
        for kind, text in body_lines:
            if first:
                p = tf_body.paragraphs[0]
                first = False
            else:
                p = tf_body.add_paragraph()

            # Apply markdown bold/italic
            parts = re.split(r"(\*\*.*?\*\*|\*.*?\*)", text)
            for part in parts:
                if part.startswith("**") and part.endswith("**"):
                    run = p.add_run()
                    run.text = part[2:-2]
                    run.font.bold = True
                elif part.startswith("*") and part.endswith("*"):
                    run = p.add_run()
                    run.text = part[1:-1]
                    run.font.italic = True
                else:
                    run = p.add_run()
                    run.text = part

            if kind == "bullet":
                p.font.size = Pt(18)
                p.font.color.rgb = TEXT_LIGHT
                p.space_before = Pt(6)
                # Add bullet character
                if not text.startswith(("1.", "2.", "3.", "4.", "5.", "6.", "7.", "8.", "9.")):
                    old_text = p.text
                    p.clear()
                    run = p.add_run()
                    run.text = f"  •  {old_text}"
                    run.font.size = Pt(18)
                    run.font.color.rgb = TEXT_LIGHT
            elif kind == "subtitle":
                p.font.size = Pt(22)
                p.font.bold = True
                p.font.color.rgb = ACCENT_LIGHT
                p.space_before = Pt(14)
            else:
                p.font.size = Pt(18)
                p.font.color.rgb = TEXT_LIGHT
                p.space_before = Pt(4)

    prs.save(filepath)


def _generate_document(title: str, content: str, format: str = "docx", language: str = "fr") -> str:
    """Generate a document file and return a download link."""
    file_id = str(uuid.uuid4())[:12]
    safe_title = re.sub(r"[^\w\s-]", "", title).strip().replace(" ", "_")[:50]
    extension = format.lower()
    if extension not in ("docx", "pdf", "pptx"):
        extension = "docx"

    filename = f"{safe_title}_{file_id}.{extension}"
    filepath = os.path.join(GENERATED_FILES_DIR, filename)

    try:
        if extension == "docx":
            _markdown_to_docx(title, content, filepath)
        elif extension == "pptx":
            _markdown_to_pptx(title, content, filepath)
        else:
            _markdown_to_pdf(title, content, filepath)

        log.info(f"[DOC_GENERATOR] Created {extension}: {filepath} ({os.path.getsize(filepath)} bytes)")

        # Return a special marker the frontend can parse
        download_url = f"/ai/documents/download/{filename}"
        icons = {"docx": "📄", "pdf": "📕", "pptx": "📊"}
        icon = icons.get(extension, "📄")
        return (
            f"Document créé avec succès !\n\n"
            f"{icon} **{title}** ({extension.upper()})\n\n"
            f"[📥 Télécharger le document]({download_url})"
        )
    except Exception as e:
        log.error(f"[DOC_GENERATOR] Error creating {extension}: {e}")
        return f"Erreur lors de la création du document : {str(e)}"


# Create the LangChain tool
document_generator_tool = StructuredTool.from_function(
    func=_generate_document,
    name="generate_document",
    description=(
        "Generate a Word (.docx), PDF, or PowerPoint (.pptx) file that the user can download. "
        "Use this tool when the user asks to create, generate, or write a document, "
        "report, letter, CV, contract, memo, article, presentation, slides, or any file they want to download. "
        "IMPORTANT: Write the FULL content in the 'content' field — do not summarize or abbreviate. "
        "The content should be in Markdown format. "
        "For PowerPoint (pptx): separate slides with '---' on its own line. "
        "Each slide should start with a # heading (slide title) followed by bullet points."
    ),
    args_schema=DocumentInput,
)
