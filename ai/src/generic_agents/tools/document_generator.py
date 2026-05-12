# ai/src/generic_agents/tools/document_generator.py
"""
LangChain tool that generates Word (.docx), PDF, Excel (.xlsx) and CSV files
from content. The agent calls this tool when the user asks to create a
document/file.
"""
import csv
import io
import os
import uuid
import re
from typing import Optional
from pydantic import BaseModel, Field
from langchain_core.tools import StructuredTool

from ..utils.logger import log
from .tool_context import current_conversation_id, current_user_id

# Directory to store generated files (inside container)
GENERATED_FILES_DIR = os.environ.get("GENERATED_FILES_DIR", "/tmp/generated_docs")
os.makedirs(GENERATED_FILES_DIR, exist_ok=True)

# Public absolute URL of the AI backend (e.g. https://ai.mindstate.tech/ai).
# Falls back to the relative /ai path for local dev where the SPA is served
# from the same origin as the API.
_PUBLIC_AI_URL = (os.getenv("PUBLIC_AI_URL") or "").rstrip("/")


class DocumentInput(BaseModel):
    title: str = Field(..., description="Document title")
    content: str = Field(
        ...,
        description=(
            "Document content. For 'docx' and 'pdf' use Markdown (# headings, "
            "**bold**, - bullets, 1. numbered, | tables |). "
            "Images and charts are supported via Markdown image syntax: "
            "![alt text](URL) — accepts https URLs, data:image/png;base64,... "
            "data URIs, or local file paths. "
            "IMPORTANT for charts: do NOT paste JSON chart specs in the "
            "content. Instead, call the 'generate_chart' tool first (one call "
            "per chart) to get a real PNG URL, then drop that URL in this "
            "content as ![Title](URL). The PDF/DOCX will embed the image. "
            "For 'xlsx' and 'csv' provide either a Markdown table OR raw CSV "
            "(comma- or semicolon-separated). The first row should be the "
            "column headers. Write the COMPLETE content — never summarize."
        ),
    )
    format: str = Field(
        "docx",
        description=(
            "Output format. One of: "
            "'docx' (Word), 'pdf', 'xlsx' (Excel spreadsheet), 'csv' "
            "(comma-separated values). Pick xlsx/csv when the user asks for "
            "tabular data, a list, a table, an export, or analysis."
        ),
    )
    language: str = Field(
        "fr",
        description="Document language code (fr, en, ar, etc.) — used for metadata",
    )


def _resolve_image_for_docx(src: str):
    """Resolve markdown image src to something docx's add_picture accepts:
    a file path (str) or a BytesIO. Returns None on failure."""
    import base64, io, urllib.request
    from pathlib import Path

    src = (src or "").strip()
    if not src:
        return None

    if src.startswith("data:"):
        try:
            _, b64 = src.split(",", 1)
            return io.BytesIO(base64.b64decode(b64))
        except Exception as e:
            log.warning(f"[DOCX] data URI image decode failed: {e}")
            return None

    if src.startswith("http://") or src.startswith("https://"):
        try:
            req = urllib.request.Request(src, headers={"User-Agent": "MindStateAI/1.0"})
            with urllib.request.urlopen(req, timeout=10) as r:
                return io.BytesIO(r.read())
        except Exception as e:
            log.warning(f"[DOCX] remote image fetch failed ({src[:80]}...): {e}")
            return None

    candidates = [Path(src)]
    if not Path(src).is_absolute():
        candidates.append(Path(GENERATED_FILES_DIR) / src)
    for p in candidates:
        if p.exists() and p.is_file():
            return str(p)
    log.warning(f"[DOCX] local image not found: {src}")
    return None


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

        # Fenced code block — consume jusqu'à la fermeture
        if stripped.startswith("```"):
            i += 1
            code_lines = []
            while i < len(lines) and not lines[i].lstrip().startswith("```"):
                code_lines.append(lines[i])
                i += 1
            i += 1  # skip closing fence (ou EOF)
            for cl in code_lines:
                p = doc.add_paragraph()
                run = p.add_run(cl if cl else " ")
                run.font.name = "Consolas"
                run.font.size = Pt(9)
            continue

        # Image block : ![alt](src)
        img_match = re.fullmatch(r"!\[([^\]]*)\]\(([^)]+)\)", stripped)
        if img_match:
            from docx.shared import Inches as _Inches
            alt_text = img_match.group(1).strip()
            src = img_match.group(2).strip()
            img_source = _resolve_image_for_docx(src)
            if img_source is not None:
                try:
                    p = doc.add_paragraph()
                    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    run = p.add_run()
                    run.add_picture(img_source, width=_Inches(5.5))
                    if alt_text:
                        cap = doc.add_paragraph(alt_text)
                        cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
                        for r in cap.runs:
                            r.italic = True
                            r.font.size = Pt(9)
                            r.font.color.rgb = RGBColor(0x8C, 0x8C, 0x8C)
                except Exception as e:
                    from ..utils.logger import log as _log
                    _log.warning(f"[DOCX] image render failed: {e}")
            i += 1
            continue

        # Horizontal rule (---, ***, ___)
        if re.fullmatch(r"[-*_]{3,}", stripped):
            doc.add_paragraph("─" * 50)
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
        SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable, Image, KeepTogether,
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
    doc_code = ParagraphStyle(
        "MSDocCode", parent=base["BodyText"],
        fontName="Courier", fontSize=9, leading=12,
        textColor=TEXT_DARK, leftIndent=8, rightIndent=8,
        spaceBefore=2, spaceAfter=2,
    )

    story = []

    # ── En-tête : logo MindState + ligne de marque
    logo_path = Path(__file__).resolve().parent.parent / "templates" / "logo_mindstate.png"
    if logo_path.exists():
        try:
            img = Image(str(logo_path), width=12 * mm, height=12 * mm, kind="proportional")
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

    def _resolve_image_src(src: str):
        """Convertit une src markdown (URL http(s), data URI base64, chemin
        local) en BytesIO pret pour ReportLab. Renvoie None si echec —
        l'image est alors silencieusement ignoree."""
        import base64, io, urllib.request

        src = (src or "").strip()
        if not src:
            return None

        # data URI : data:image/png;base64,xxxx
        if src.startswith("data:"):
            try:
                _, b64 = src.split(",", 1)
                return io.BytesIO(base64.b64decode(b64))
            except Exception as e:
                log.warning(f"[PDF] data URI image decode failed: {e}")
                return None

        # URL distante
        if src.startswith("http://") or src.startswith("https://"):
            try:
                req = urllib.request.Request(src, headers={"User-Agent": "MindStateAI/1.0"})
                with urllib.request.urlopen(req, timeout=10) as r:
                    return io.BytesIO(r.read())
            except Exception as e:
                log.warning(f"[PDF] remote image fetch failed ({src[:80]}...): {e}")
                return None

        # Chemin local (absolu ou relatif au repertoire des fichiers generes)
        candidates = [Path(src)]
        if not Path(src).is_absolute():
            candidates.append(Path(GENERATED_FILES_DIR) / src)
        for p in candidates:
            if p.exists() and p.is_file():
                return str(p)
        log.warning(f"[PDF] local image not found: {src}")
        return None

    def _strip_emphasis(s: str) -> str:
        """Retire les marqueurs **bold** / *italic* — utilisé pour les titres
        de section (déjà rendus en gras visuellement)."""
        s = re.sub(r"\*\*(.*?)\*\*", r"\1", s)
        s = re.sub(r"\*(.*?)\*", r"\1", s)
        return s

    LINK_COLOR = PINK.hexval()

    def _inline_md(s: str) -> str:
        """Convertit le markdown inline (links, code, bold, italic) en balises
        ReportLab. Utilisé pour body, bullets ET cellules de tableau."""
        # [texte](url) → <link href="url">texte</link> (avant code/bold)
        s = re.sub(
            r"\[([^\]]+)\]\((https?://[^)\s]+)\)",
            lambda m: f'<link href="{m.group(2)}" color="{LINK_COLOR}"><u>{m.group(1)}</u></link>',
            s,
        )
        # Inline `code` → font Courier
        s = re.sub(
            r"`([^`]+)`",
            lambda m: f'<font face="Courier" size="9">{m.group(1)}</font>',
            s,
        )
        s = re.sub(r"\*\*(.*?)\*\*", r"<b>\1</b>", s)
        s = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"<i>\1</i>", s)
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

        # Fenced code block (```lang ... ```) — consume jusqu'à la fermeture
        if stripped.startswith("```"):
            i += 1
            code_lines = []
            while i < len(lines) and not lines[i].lstrip().startswith("```"):
                code_lines.append(lines[i])
                i += 1
            i += 1  # skip closing fence (ou EOF)
            if code_lines:
                from xml.sax.saxutils import escape as _xml_escape
                code_html = "<br/>".join(
                    _xml_escape(ln).replace(" ", "&nbsp;") for ln in code_lines
                )
                code_table = Table(
                    [[Paragraph(code_html, doc_code)]],
                    colWidths=[A4[0] - 4 * cm],
                )
                code_table.setStyle(TableStyle([
                    ("BACKGROUND", (0, 0), (-1, -1), BG_SUBTLE),
                    ("BOX", (0, 0), (-1, -1), 0.3, BORDER_LIGHT),
                    ("LEFTPADDING", (0, 0), (-1, -1), 10),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                    ("TOPPADDING", (0, 0), (-1, -1), 8),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                ]))
                story.append(Spacer(1, 4))
                story.append(code_table)
                story.append(Spacer(1, 6))
            continue

        # Image block : ![alt](src)  — src = URL, data URI, ou chemin local
        img_match = re.fullmatch(r"!\[([^\]]*)\]\(([^)]+)\)", stripped)
        if img_match:
            alt_text = img_match.group(1).strip()
            src = img_match.group(2).strip()
            img_data = _resolve_image_src(src)
            if img_data is not None:
                try:
                    max_w = A4[0] - 4 * cm
                    img = Image(img_data, width=max_w, height=max_w * 0.55,
                                kind="proportional")
                    img.hAlign = "CENTER"

                    block = []
                    # Si le flowable juste avant est un titre/paragraphe court
                    # (sans Spacer entre), on le sort de la story et on l'inclut
                    # dans le KeepTogether pour eviter un saut de page entre
                    # le titre et le chart.
                    if story and isinstance(story[-1], Paragraph):
                        prev = story.pop()
                        block.append(prev)

                    block.append(Spacer(1, 6))
                    block.append(img)

                    if alt_text:
                        cap_style = ParagraphStyle(
                            "MSDocCaption", parent=base["BodyText"],
                            fontSize=9, leading=12, textColor=TEXT_MUTED,
                            alignment=1, spaceBefore=4, spaceAfter=8,
                        )
                        block.append(Paragraph(f"<i>{alt_text}</i>", cap_style))
                    else:
                        block.append(Spacer(1, 8))

                    story.append(KeepTogether(block))
                except Exception as e:
                    log.warning(f"[PDF] image render failed: {e}")
            i += 1
            continue

        # Horizontal rule (---, ***, ___) → hairline gris
        if re.fullmatch(r"[-*_]{3,}", stripped):
            story.append(Spacer(1, 4))
            story.append(HRFlowable(
                width="100%", thickness=0.4, color=BORDER_LIGHT,
                spaceBefore=0, spaceAfter=4,
            ))
            i += 1
            continue

        # Markdown inline → ReportLab inline tags (links, code, bold, italic)
        text = _inline_md(stripped)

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
                    t_data.append([Paragraph(_inline_md(c), doc_table_cell) for c in row])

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



def _parse_tabular_content(content: str) -> list[list[str]]:
    """
    Best-effort parse of LLM-generated tabular content into rows.
    Accepts: Markdown tables (| a | b |), CSV/TSV/semicolon-separated, or
    bullet/numbered key-value lists as a 2-column fallback.
    """
    text = (content or "").strip()
    if not text:
        return []

    lines = [ln for ln in text.splitlines() if ln.strip()]

    # 1) Markdown table
    md_rows: list[list[str]] = []
    for ln in lines:
        s = ln.strip()
        if s.startswith("|") and s.endswith("|"):
            # skip separator rows like |---|---|
            cells = [c.strip() for c in s.strip("|").split("|")]
            if all(re.fullmatch(r":?-+:?", c) for c in cells if c):
                continue
            md_rows.append(cells)
    if len(md_rows) >= 2:
        return md_rows

    # 2) CSV / semicolon / tab — try sniffing
    sample = "\n".join(lines[:10])
    for delim in [",", ";", "\t"]:
        if any(delim in ln for ln in lines[:5]):
            try:
                reader = csv.reader(io.StringIO("\n".join(lines)), delimiter=delim)
                rows = [r for r in reader if any(c.strip() for c in r)]
                if len(rows) >= 2 and max(len(r) for r in rows) >= 2:
                    return [[c.strip() for c in r] for r in rows]
            except Exception:
                pass

    # 3) Fallback: 2 columns from "Key: value" or "- Key: value"
    kv_rows: list[list[str]] = [["Champ", "Valeur"]]
    for ln in lines:
        s = re.sub(r"^[-*\d.\s]+", "", ln).strip()
        if ":" in s:
            k, v = s.split(":", 1)
            if k.strip() and v.strip():
                kv_rows.append([k.strip(), v.strip()])
    if len(kv_rows) >= 2:
        return kv_rows

    # Last resort: every line a single cell
    return [[ln] for ln in lines]


def _markdown_to_xlsx(title: str, content: str, filepath: str):
    """Generate a styled Excel spreadsheet from tabular markdown/CSV content."""
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill, Border, Side
    from openpyxl.utils import get_column_letter

    rows = _parse_tabular_content(content)
    wb = Workbook()
    ws = wb.active
    ws.title = (title[:30] or "Données").replace("/", "-")

    if not rows:
        ws.append([title])
    else:
        for r in rows:
            ws.append(r)

        # Header styling (MindState pink)
        header_fill = PatternFill("solid", fgColor="C43A92")
        header_font = Font(bold=True, color="FFFFFF", size=11)
        thin = Side(border_style="thin", color="E2E8F0")
        border = Border(left=thin, right=thin, top=thin, bottom=thin)

        for cell in ws[1]:
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="left", vertical="center")
            cell.border = border

        # Auto-fit columns (cap at 60)
        for col_idx in range(1, ws.max_column + 1):
            letter = get_column_letter(col_idx)
            max_len = 0
            for cell in ws[letter]:
                v = "" if cell.value is None else str(cell.value)
                if len(v) > max_len:
                    max_len = len(v)
            ws.column_dimensions[letter].width = min(max(12, max_len + 2), 60)

        # Body alignment + borders
        for row in ws.iter_rows(min_row=2, max_row=ws.max_row):
            for cell in row:
                cell.alignment = Alignment(wrap_text=True, vertical="top")
                cell.border = border

        ws.freeze_panes = "A2"

    wb.save(filepath)


def _markdown_to_csv(title: str, content: str, filepath: str):
    """Generate a UTF-8 CSV with BOM (Excel-friendly)."""
    rows = _parse_tabular_content(content)
    if not rows:
        rows = [[title]]

    # utf-8-sig adds BOM so Excel opens accents correctly
    with open(filepath, "w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f, delimiter=",", quoting=csv.QUOTE_MINIMAL)
        for r in rows:
            writer.writerow(r)


def _build_download_url(filename: str) -> str:
    path = f"/documents/download/{filename}"
    if _PUBLIC_AI_URL:
        return f"{_PUBLIC_AI_URL}{path}"
    return f"/ai{path}"


def _persist_conversation_asset(
    filename: str,
    title: str,
    extension: str,
    filepath: str,
    download_url: str,
) -> None:
    """Best-effort recording of a generated artifact against the active
    conversation. Silently no-ops if no contextvars are set or DB write
    fails — the user still gets the file via the returned link."""
    conv_id = current_conversation_id.get()
    user_id = current_user_id.get()
    if not conv_id or not user_id:
        return

    try:
        from ai.src.data.db import SessionLocal
        from ..db.models import ConversationAsset

        try:
            size = os.path.getsize(filepath)
        except OSError:
            size = None

        db = SessionLocal()
        try:
            asset = ConversationAsset(
                conversation_id=conv_id,
                user_id=user_id,
                filename=filename,
                title=title,
                format=extension,
                size_bytes=size,
                download_url=download_url,
            )
            db.add(asset)
            db.commit()
        finally:
            db.close()
    except Exception as e:
        log.warning(f"[DOC_GENERATOR] Failed to persist asset record: {e}")


def _generate_document(title: str, content: str, format: str = "docx", language: str = "fr") -> str:
    """Generate a document file and return a download link."""
    file_id = str(uuid.uuid4())[:12]
    safe_title = re.sub(r"[^\w\s-]", "", title).strip().replace(" ", "_")[:50] or "document"
    extension = (format or "docx").lower().lstrip(".")
    if extension not in ("docx", "pdf", "xlsx", "csv"):
        extension = "docx"

    filename = f"{safe_title}_{file_id}.{extension}"
    filepath = os.path.join(GENERATED_FILES_DIR, filename)

    try:
        if extension == "docx":
            _markdown_to_docx(title, content, filepath)
        elif extension == "pdf":
            _markdown_to_pdf(title, content, filepath)
        elif extension == "xlsx":
            _markdown_to_xlsx(title, content, filepath)
        elif extension == "csv":
            _markdown_to_csv(title, content, filepath)

        log.info(f"[DOC_GENERATOR] Created {extension}: {filepath} ({os.path.getsize(filepath)} bytes)")

        download_url = _build_download_url(filename)
        _persist_conversation_asset(filename, title, extension, filepath, download_url)
        return (
            f"Document créé avec succès !\n\n"
            f"**{title}** ({extension.upper()})\n\n"
            f"[Télécharger le document]({download_url})"
        )
    except Exception as e:
        log.error(f"[DOC_GENERATOR] Error creating {extension}: {e}", exc_info=True)
        return f"Erreur lors de la création du document : {str(e)}"


# Create the LangChain tool
document_generator_tool = StructuredTool.from_function(
    func=_generate_document,
    name="generate_document",
    description=(
        "Generate a downloadable file in Word (.docx), PDF, Excel (.xlsx) or CSV. "
        "Use this tool whenever the user asks for a document, report, letter, "
        "CV, contract, memo, article, spreadsheet, table, dataset, list export, "
        "or any file they want to download. "
        "Pick 'xlsx' or 'csv' when the user asks for tabular data, a sheet, "
        "an export, a list of items with columns, a comparison table, or "
        "anything that fits naturally in rows/columns. "
        "Pick 'docx' or 'pdf' for prose, reports, letters, CVs, articles. "
        "IMPORTANT: Write the FULL content — do not summarize or abbreviate."
    ),
    args_schema=DocumentInput,
)
