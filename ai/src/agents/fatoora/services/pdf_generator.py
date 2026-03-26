# ai/src/agents/fatoora/services/pdf_generator.py
"""Professional PDF invoice generator for Tunisian e-invoicing."""

import io
import os
from datetime import datetime

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, Image, HRFlowable,
)
from reportlab.lib.enums import TA_LEFT, TA_RIGHT, TA_CENTER


# ── Styles ──────────────────────────────────────────────

BRAND_GREEN = colors.HexColor("#059669")
BRAND_GREEN_LIGHT = colors.HexColor("#ecfdf5")
DARK_TEXT = colors.HexColor("#0f172a")
GRAY_TEXT = colors.HexColor("#64748b")
BORDER_COLOR = colors.HexColor("#e5e7eb")

STYLE_TITLE = ParagraphStyle("title", fontName="Helvetica-Bold", fontSize=22, textColor=BRAND_GREEN, leading=26)
STYLE_SUBTITLE = ParagraphStyle("subtitle", fontName="Helvetica", fontSize=10, textColor=GRAY_TEXT, leading=14)
STYLE_LABEL = ParagraphStyle("label", fontName="Helvetica-Bold", fontSize=9, textColor=GRAY_TEXT, leading=12)
STYLE_VALUE = ParagraphStyle("value", fontName="Helvetica", fontSize=10, textColor=DARK_TEXT, leading=14)
STYLE_VALUE_BOLD = ParagraphStyle("value_bold", fontName="Helvetica-Bold", fontSize=10, textColor=DARK_TEXT, leading=14)
STYLE_SECTION = ParagraphStyle("section", fontName="Helvetica-Bold", fontSize=11, textColor=BRAND_GREEN, leading=16, spaceBefore=12)
STYLE_FOOTER = ParagraphStyle("footer", fontName="Helvetica", fontSize=8, textColor=GRAY_TEXT, alignment=TA_CENTER, leading=10)
STYLE_TOTAL_LABEL = ParagraphStyle("total_label", fontName="Helvetica-Bold", fontSize=11, textColor=DARK_TEXT, alignment=TA_RIGHT, leading=14)
STYLE_TOTAL_VALUE = ParagraphStyle("total_value", fontName="Helvetica-Bold", fontSize=14, textColor=BRAND_GREEN, alignment=TA_RIGHT, leading=18)


def generate_invoice_pdf(invoice: dict, logo_path: str | None = None) -> bytes:
    """
    Generate a professional PDF invoice.

    Args:
        invoice: Structured invoice dict (same format as TEIF builder)
        logo_path: Optional path to company logo image

    Returns:
        PDF bytes
    """
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4,
        leftMargin=20 * mm, rightMargin=20 * mm,
        topMargin=15 * mm, bottomMargin=20 * mm,
    )

    elements = []
    page_width = A4[0] - 40 * mm  # usable width

    # ── Header: Logo + Invoice info ──────────────────────
    emitter = invoice.get("emitter", {})
    inv_number = invoice.get("invoice_number", "---")
    inv_date = invoice.get("date", datetime.utcnow().strftime("%Y-%m-%d"))

    header_left = []
    if logo_path and os.path.exists(logo_path):
        try:
            logo = Image(logo_path, width=50 * mm, height=20 * mm, kind="proportional")
            header_left.append(logo)
            header_left.append(Spacer(1, 3 * mm))
        except Exception:
            pass

    header_left.append(Paragraph(emitter.get("name", ""), STYLE_VALUE_BOLD))
    header_left.append(Paragraph(emitter.get("address", ""), STYLE_VALUE))
    if emitter.get("tax_id"):
        header_left.append(Paragraph(f"MF: {emitter['tax_id']}", STYLE_VALUE))
    if emitter.get("phone"):
        header_left.append(Paragraph(f"Tel: {emitter['phone']}", STYLE_VALUE))
    if emitter.get("email"):
        header_left.append(Paragraph(f"Email: {emitter['email']}", STYLE_VALUE))

    header_right_data = [
        [Paragraph("FACTURE", STYLE_TITLE)],
        [Paragraph(f"N\u00b0 {inv_number}", STYLE_VALUE_BOLD)],
        [Paragraph(f"Date : {inv_date}", STYLE_VALUE)],
        [Paragraph(f"Devise : {invoice.get('currency', 'TND')}", STYLE_SUBTITLE)],
    ]
    header_right_table = Table(header_right_data, colWidths=[page_width * 0.45])
    header_right_table.setStyle(TableStyle([
        ("ALIGN", (0, 0), (-1, -1), "RIGHT"),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))

    # Combine left and right in a table
    header_table = Table(
        [[header_left, header_right_table]],
        colWidths=[page_width * 0.55, page_width * 0.45],
    )
    header_table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    elements.append(header_table)
    elements.append(Spacer(1, 6 * mm))

    # Green divider
    elements.append(HRFlowable(width="100%", thickness=2, color=BRAND_GREEN, spaceBefore=2, spaceAfter=8))

    # ── Client info ──────────────────────────────────────
    client = invoice.get("client", {})
    elements.append(Paragraph("FACTURER \u00c0", STYLE_SECTION))

    client_data = []
    if client.get("name"):
        client_data.append([Paragraph("Client", STYLE_LABEL), Paragraph(client["name"], STYLE_VALUE_BOLD)])
    if client.get("address"):
        client_data.append([Paragraph("Adresse", STYLE_LABEL), Paragraph(client["address"], STYLE_VALUE)])
    if client.get("tax_id"):
        client_data.append([Paragraph("Matricule fiscal", STYLE_LABEL), Paragraph(client["tax_id"], STYLE_VALUE)])

    if client_data:
        client_table = Table(client_data, colWidths=[page_width * 0.25, page_width * 0.75])
        client_table.setStyle(TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("TOPPADDING", (0, 0), (-1, -1), 2),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
        ]))
        elements.append(client_table)

    elements.append(Spacer(1, 6 * mm))

    # ── Invoice lines ────────────────────────────────────
    lines = invoice.get("lines", [])

    # Table header
    line_header = [
        Paragraph("#", ParagraphStyle("lh", fontName="Helvetica-Bold", fontSize=9, textColor=colors.white)),
        Paragraph("Description", ParagraphStyle("lh", fontName="Helvetica-Bold", fontSize=9, textColor=colors.white)),
        Paragraph("Qté", ParagraphStyle("lh", fontName="Helvetica-Bold", fontSize=9, textColor=colors.white, alignment=TA_CENTER)),
        Paragraph("P.U. HT", ParagraphStyle("lh", fontName="Helvetica-Bold", fontSize=9, textColor=colors.white, alignment=TA_RIGHT)),
        Paragraph("TVA", ParagraphStyle("lh", fontName="Helvetica-Bold", fontSize=9, textColor=colors.white, alignment=TA_CENTER)),
        Paragraph("Total HT", ParagraphStyle("lh", fontName="Helvetica-Bold", fontSize=9, textColor=colors.white, alignment=TA_RIGHT)),
    ]

    table_data = [line_header]
    total_ht = 0.0
    total_tva = 0.0

    for idx, line in enumerate(lines, 1):
        qty = float(line.get("quantity", 1))
        price = float(line.get("unit_price", 0))
        vat_rate = float(line.get("vat_rate", 19))
        line_total = qty * price
        line_vat = line_total * (vat_rate / 100)
        total_ht += line_total
        total_tva += line_vat

        row = [
            Paragraph(str(idx), STYLE_VALUE),
            Paragraph(line.get("description", ""), STYLE_VALUE),
            Paragraph(str(int(qty) if qty == int(qty) else qty), ParagraphStyle("c", fontName="Helvetica", fontSize=10, alignment=TA_CENTER)),
            Paragraph(f"{price:,.3f}", ParagraphStyle("r", fontName="Helvetica", fontSize=10, alignment=TA_RIGHT)),
            Paragraph(f"{vat_rate:.0f}%", ParagraphStyle("c", fontName="Helvetica", fontSize=10, alignment=TA_CENTER)),
            Paragraph(f"{line_total:,.3f}", ParagraphStyle("r", fontName="Helvetica-Bold", fontSize=10, alignment=TA_RIGHT)),
        ]
        table_data.append(row)

    col_widths = [
        page_width * 0.06, page_width * 0.38, page_width * 0.1,
        page_width * 0.16, page_width * 0.1, page_width * 0.2,
    ]

    lines_table = Table(table_data, colWidths=col_widths, repeatRows=1)
    lines_table.setStyle(TableStyle([
        # Header row
        ("BACKGROUND", (0, 0), (-1, 0), BRAND_GREEN),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        # Alternating rows
        *[("BACKGROUND", (0, i), (-1, i), BRAND_GREEN_LIGHT if i % 2 == 0 else colors.white) for i in range(1, len(table_data))],
        # Grid
        ("GRID", (0, 0), (-1, -1), 0.5, BORDER_COLOR),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
    ]))
    elements.append(lines_table)
    elements.append(Spacer(1, 6 * mm))

    # ── Totals ───────────────────────────────────────────
    stamp = float(invoice.get("stamp_duty", 1.0 if total_ht + total_tva > 500 else 0.0))
    total_ttc = total_ht + total_tva + stamp

    currency = invoice.get("currency", "TND")
    totals_data = [
        [Paragraph("Total HT", STYLE_LABEL), Paragraph(f"{total_ht:,.3f} {currency}", STYLE_VALUE_BOLD)],
        [Paragraph("TVA", STYLE_LABEL), Paragraph(f"{total_tva:,.3f} {currency}", STYLE_VALUE)],
    ]
    if stamp > 0:
        totals_data.append([Paragraph("Timbre fiscal", STYLE_LABEL), Paragraph(f"{stamp:,.3f} {currency}", STYLE_VALUE)])
    totals_data.append([
        Paragraph("TOTAL TTC", ParagraphStyle("ttc_label", fontName="Helvetica-Bold", fontSize=13, textColor=DARK_TEXT, alignment=TA_RIGHT)),
        Paragraph(f"{total_ttc:,.3f} {currency}", ParagraphStyle("ttc_val", fontName="Helvetica-Bold", fontSize=14, textColor=BRAND_GREEN, alignment=TA_RIGHT)),
    ])

    totals_table = Table(totals_data, colWidths=[page_width * 0.7, page_width * 0.3])
    totals_table.setStyle(TableStyle([
        ("ALIGN", (0, 0), (0, -1), "RIGHT"),
        ("ALIGN", (1, 0), (1, -1), "RIGHT"),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        # Bold line above total TTC
        ("LINEABOVE", (0, -1), (-1, -1), 1.5, BRAND_GREEN),
        ("TOPPADDING", (0, -1), (-1, -1), 8),
    ]))
    elements.append(totals_table)
    elements.append(Spacer(1, 8 * mm))

    # ── Payment terms ────────────────────────────────────
    payment_terms = invoice.get("payment_terms", "Paiement \u00e0 30 jours")
    elements.append(Paragraph("CONDITIONS DE PAIEMENT", STYLE_SECTION))
    elements.append(Paragraph(payment_terms, STYLE_VALUE))
    elements.append(Spacer(1, 10 * mm))

    # ── Footer ───────────────────────────────────────────
    elements.append(HRFlowable(width="100%", thickness=0.5, color=BORDER_COLOR, spaceBefore=4, spaceAfter=6))
    elements.append(Paragraph(
        f"Facture g\u00e9n\u00e9r\u00e9e par Fatoora AI \u2014 Conforme aux normes TEIF / El Fatoora (Tunisie) \u2014 {datetime.utcnow().strftime('%d/%m/%Y %H:%M')}",
        STYLE_FOOTER,
    ))

    # Build PDF
    doc.build(elements)
    return buf.getvalue()
