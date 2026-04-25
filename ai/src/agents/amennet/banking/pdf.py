"""Amen Bank-branded PDF generators (RIB, attestations, statements)."""
from __future__ import annotations
import io
import os
from datetime import datetime
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, Image, HRFlowable,
)
from reportlab.lib.enums import TA_LEFT, TA_RIGHT, TA_CENTER

# ── Amen Bank brand palette ─────────────────────────────────────
AMEN_GREEN = colors.HexColor("#03943F")
AMEN_GREEN_DARK = colors.HexColor("#027a33")
AMEN_GREEN_LIGHT = colors.HexColor("#e8f5ec")
AMEN_ACCENT = colors.HexColor("#f4a900")
DARK_TEXT = colors.HexColor("#0d3b1f")
GRAY_TEXT = colors.HexColor("#64748b")
BORDER = colors.HexColor("#d1d5db")
BG_LIGHT = colors.HexColor("#f9fafb")

# ── Logo path (relative to this file) ───────────────────────────
LOGO_PATH = Path(__file__).parent.parent / "assets" / "amen_bank_logo.png"

# ── Styles ──────────────────────────────────────────────────────
S_TITLE = ParagraphStyle("title", fontName="Helvetica-Bold", fontSize=20, textColor=AMEN_GREEN, leading=24)
S_SUBTITLE = ParagraphStyle("subtitle", fontName="Helvetica", fontSize=10, textColor=GRAY_TEXT, leading=13)
S_SECTION = ParagraphStyle("section", fontName="Helvetica-Bold", fontSize=12, textColor=AMEN_GREEN_DARK, leading=16, spaceBefore=10, spaceAfter=6)
S_LABEL = ParagraphStyle("label", fontName="Helvetica-Bold", fontSize=9, textColor=GRAY_TEXT, leading=12)
S_VALUE = ParagraphStyle("value", fontName="Helvetica", fontSize=10, textColor=DARK_TEXT, leading=14)
S_VALUE_BOLD = ParagraphStyle("value_bold", fontName="Helvetica-Bold", fontSize=10, textColor=DARK_TEXT, leading=14)
S_VALUE_MONO = ParagraphStyle("value_mono", fontName="Courier", fontSize=10, textColor=DARK_TEXT, leading=14)
S_VALUE_LARGE = ParagraphStyle("value_large", fontName="Helvetica-Bold", fontSize=14, textColor=AMEN_GREEN_DARK, leading=18)
S_FOOTER = ParagraphStyle("footer", fontName="Helvetica", fontSize=8, textColor=GRAY_TEXT, alignment=TA_CENTER, leading=11)
S_FOOTER_BOLD = ParagraphStyle("footer_bold", fontName="Helvetica-Bold", fontSize=8, textColor=GRAY_TEXT, alignment=TA_CENTER, leading=11)
S_BODY = ParagraphStyle("body", fontName="Helvetica", fontSize=10, textColor=DARK_TEXT, leading=15, spaceAfter=8)


# ── Common header / footer ─────────────────────────────────────

def _header_band(doc_title: str, doc_subtitle: str = "") -> list:
    """Builds the top branded header used by every Amen Bank PDF."""
    elements = []
    rows = []

    # Logo (if available) + bank wordmark column
    left_cell = []
    if LOGO_PATH.exists():
        try:
            logo = Image(str(LOGO_PATH), width=42 * mm, height=18 * mm, kind="proportional")
            left_cell.append(logo)
        except Exception:
            left_cell.append(Paragraph("<b>Amen Bank</b>", S_TITLE))
    else:
        left_cell.append(Paragraph("<b>Amen Bank</b>", S_TITLE))
    left_cell.append(Spacer(1, 2 * mm))
    left_cell.append(Paragraph("Le Partenaire de votre Succès", S_SUBTITLE))

    # Title column
    right_cell = [Paragraph(doc_title, S_TITLE)]
    if doc_subtitle:
        right_cell.append(Paragraph(doc_subtitle, S_SUBTITLE))
    right_cell.append(Spacer(1, 2 * mm))
    right_cell.append(Paragraph(
        f"<font color='#64748b'>Émis le {datetime.now().strftime('%d/%m/%Y à %H:%M')}</font>",
        S_SUBTITLE,
    ))

    rows.append([left_cell, right_cell])

    tbl = Table(rows, colWidths=[80 * mm, 90 * mm])
    tbl.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ALIGN", (0, 0), (0, 0), "LEFT"),
        ("ALIGN", (1, 0), (1, 0), "RIGHT"),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 0),
    ]))
    elements.append(tbl)
    elements.append(Spacer(1, 4 * mm))
    elements.append(HRFlowable(width="100%", thickness=2, color=AMEN_GREEN))
    elements.append(Spacer(1, 6 * mm))
    return elements


def _footer_band() -> list:
    """Footer with legal compliance bar."""
    return [
        Spacer(1, 8 * mm),
        HRFlowable(width="100%", thickness=0.5, color=BORDER),
        Spacer(1, 3 * mm),
        Paragraph(
            "AMEN BANK SA · Avenue Mohamed V · 1002 Tunis-Belvédère · Tél: 71 148 000 · "
            "<a href='https://www.amenbank.com.tn' color='#03943F'>www.amenbank.com.tn</a>",
            S_FOOTER,
        ),
        Paragraph(
            "Capital social: 132 230 000 TND · MF: 000MA013 · RC: B112491996 · "
            "Conformité BCT 2021-05 · ISO 27001 · RGPD",
            S_FOOTER,
        ),
        Spacer(1, 2 * mm),
        Paragraph("© 2000 — 2026 Amen Bank · Tous droits réservés", S_FOOTER_BOLD),
    ]


def _kv_table(rows: list[tuple[str, str]], col_widths: tuple[int, int] = (45, 125)) -> Table:
    """Two-column key/value table styled for Amen Bank documents."""
    data = []
    for label, value in rows:
        data.append([
            Paragraph(label.upper(), S_LABEL),
            Paragraph(value, S_VALUE),
        ])
    tbl = Table(data, colWidths=[col_widths[0] * mm, col_widths[1] * mm])
    tbl.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ("BACKGROUND", (0, 0), (-1, -1), BG_LIGHT),
        ("LINEBELOW", (0, 0), (-1, -2), 0.5, BORDER),
        ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
    ]))
    return tbl


def _build_pdf(elements: list) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4,
        leftMargin=20 * mm, rightMargin=20 * mm,
        topMargin=18 * mm, bottomMargin=20 * mm,
        title="Amen Bank", author="Amen Bank",
    )
    doc.build(elements)
    buf.seek(0)
    return buf.read()


# ─────────────────────────────────────────────────────────────────
# RIB
# ─────────────────────────────────────────────────────────────────

def build_rib_pdf(account: dict, holder_full_name: str) -> bytes:
    """Generate a Relevé d'Identité Bancaire PDF."""
    el: list = []
    el += _header_band("Relevé d'Identité Bancaire", "RIB officiel — usage légal")

    el.append(Paragraph("Titulaire du compte", S_SECTION))
    el.append(_kv_table([
        ("Nom complet", holder_full_name),
        ("Identifiant client", account.get("user_id", "")),
    ]))
    el.append(Spacer(1, 6 * mm))

    el.append(Paragraph("Coordonnées bancaires", S_SECTION))
    el.append(_kv_table([
        ("Banque", "Amen Bank SA"),
        ("Code BIC / SWIFT", "CFCTTNTT"),
        ("Agence", account.get("agency", "—")),
        ("Type de compte", "Compte courant" if account.get("type") == "current" else "Compte épargne"),
        ("Libellé", account.get("label", "")),
        ("N° de compte", account.get("account_number", "")),
        ("RIB", account.get("rib", "")),
        ("IBAN", account.get("iban", "")),
        ("Devise", account.get("currency", "TND")),
    ]))

    el.append(Spacer(1, 8 * mm))
    el.append(Paragraph(
        "<i>Ce Relevé d'Identité Bancaire vous est remis pour vous permettre de recevoir "
        "des virements ou de mettre en place des prélèvements automatiques. Communiquez-le "
        "à votre employeur, à vos créanciers ou à toute personne devant créditer votre compte.</i>",
        S_BODY,
    ))

    el += _footer_band()
    return _build_pdf(el)


# ─────────────────────────────────────────────────────────────────
# Attestations
# ─────────────────────────────────────────────────────────────────

ATTESTATION_TITLES = {
    "attestation_rib": "Attestation de RIB",
    "attestation_solde": "Attestation de solde",
    "attestation_compte": "Attestation d'existence de compte",
    "attestation_non_engagement": "Attestation de non-engagement",
}


def build_attestation_pdf(
    attestation_type: str,
    document_id: str,
    account: dict,
    holder_full_name: str,
) -> bytes:
    """Generate an Amen Bank-branded attestation PDF."""
    title = ATTESTATION_TITLES.get(attestation_type, "Attestation bancaire")

    el: list = []
    el += _header_band(title, f"Document n° {document_id}")

    # Body — formal banking letter
    el.append(Paragraph("Objet de l'attestation", S_SECTION))

    body_text = _attestation_body_text(attestation_type, account, holder_full_name)
    el.append(Paragraph(body_text, S_BODY))

    el.append(Spacer(1, 6 * mm))

    el.append(Paragraph("Informations du compte", S_SECTION))
    rows = [
        ("Titulaire", holder_full_name),
        ("Type de compte", "Compte courant" if account.get("type") == "current" else "Compte épargne"),
        ("Libellé", account.get("label", "")),
        ("N° de compte", account.get("account_number", "")),
        ("IBAN", account.get("iban", "")),
        ("Agence", account.get("agency", "—")),
        ("Devise", account.get("currency", "TND")),
    ]
    if attestation_type == "attestation_solde":
        rows.append(("Solde au jour", f"{account.get('balance', 0):,.3f} {account.get('currency', 'TND')}".replace(",", " ")))

    el.append(_kv_table(rows))

    el.append(Spacer(1, 10 * mm))

    # Validity note
    el.append(Paragraph(
        f"<b>Validité :</b> ce document est valable 30 jours à compter de sa date d'émission "
        f"({datetime.now().strftime('%d/%m/%Y')}).",
        S_BODY,
    ))

    # Signature block
    el.append(Spacer(1, 14 * mm))
    sig_table = Table(
        [[
            "",
            Paragraph(
                "Pour Amen Bank<br/><br/>"
                "<b>Direction de la Clientèle</b><br/>"
                f"<font color='{AMEN_GREEN_DARK.hexval()}'><b>[Cachet et signature]</b></font>",
                S_VALUE,
            ),
        ]],
        colWidths=[100 * mm, 70 * mm],
    )
    sig_table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    el.append(sig_table)

    el += _footer_band()
    return _build_pdf(el)


def _attestation_body_text(attestation_type: str, account: dict, holder: str) -> str:
    today = datetime.now().strftime("%d/%m/%Y")
    iban = account.get("iban", "")
    balance = account.get("balance", 0)
    currency = account.get("currency", "TND")

    if attestation_type == "attestation_rib":
        return (
            f"Nous, soussignés, <b>Amen Bank SA</b>, attestons que <b>{holder}</b> est titulaire "
            f"du compte référencé sous l'IBAN <b>{iban}</b> ouvert dans nos livres. "
            f"La présente attestation est délivrée à la demande de l'intéressé(e) pour servir et valoir "
            f"ce que de droit."
        )

    if attestation_type == "attestation_solde":
        return (
            f"Nous, soussignés, <b>Amen Bank SA</b>, attestons que le compte de <b>{holder}</b> "
            f"(IBAN <b>{iban}</b>) ouvert dans nos livres présente, à la date du <b>{today}</b>, "
            f"un solde créditeur de <b>{balance:,.3f} {currency}</b>".replace(",", " ") + ". "
            f"La présente attestation est délivrée à la demande de l'intéressé(e) pour servir et valoir "
            f"ce que de droit."
        )

    if attestation_type == "attestation_non_engagement":
        return (
            f"Nous, soussignés, <b>Amen Bank SA</b>, attestons que <b>{holder}</b>, titulaire du compte "
            f"<b>{iban}</b>, n'a aucun engagement de crédit en cours dans nos livres à la date du <b>{today}</b>. "
            f"La présente attestation est délivrée pour servir et valoir ce que de droit."
        )

    # Default: existence of account
    return (
        f"Nous, soussignés, <b>Amen Bank SA</b>, attestons que <b>{holder}</b> est titulaire du compte "
        f"<b>{iban}</b> ouvert dans nos livres et toujours en activité à la date du <b>{today}</b>. "
        f"La présente attestation est délivrée à la demande de l'intéressé(e) pour servir et valoir "
        f"ce que de droit."
    )


# ─────────────────────────────────────────────────────────────────
# Statement (Relevé de compte) PDF
# ─────────────────────────────────────────────────────────────────

def build_statement_pdf(
    account: dict,
    holder_full_name: str,
    transactions: list[dict],
    period_label: str = "30 derniers jours",
) -> bytes:
    el: list = []
    el += _header_band("Relevé de compte", f"Période : {period_label}")

    # Account summary
    el.append(_kv_table([
        ("Titulaire", holder_full_name),
        ("Compte", f"{account.get('label', '')} — {account.get('account_number', '')}"),
        ("IBAN", account.get("iban", "")),
        ("Agence", account.get("agency", "—")),
        ("Solde au {}".format(datetime.now().strftime("%d/%m/%Y")),
         f"{account.get('balance', 0):,.3f} {account.get('currency', 'TND')}".replace(",", " ")),
    ]))
    el.append(Spacer(1, 6 * mm))

    # Transactions table
    el.append(Paragraph("Détail des opérations", S_SECTION))

    header = ["Date", "Type", "Libellé", "Débit", "Crédit", "Solde"]
    data = [header]
    total_debit = 0.0
    total_credit = 0.0
    for tx in transactions:
        amt = float(tx.get("amount", 0))
        debit = f"{abs(amt):,.3f}".replace(",", " ") if amt < 0 else ""
        credit = f"{amt:,.3f}".replace(",", " ") if amt > 0 else ""
        bal = f"{float(tx.get('balance_after', 0)):,.3f}".replace(",", " ")
        if amt < 0:
            total_debit += abs(amt)
        else:
            total_credit += amt
        data.append([
            _fmt_date(tx.get("date", "")),
            (tx.get("type", "") or "").upper()[:6],
            (tx.get("label", "") or "")[:40],
            debit,
            credit,
            bal,
        ])

    # Totals row
    data.append([
        "", "", "TOTAUX",
        f"{total_debit:,.3f}".replace(",", " "),
        f"{total_credit:,.3f}".replace(",", " "),
        "",
    ])

    tbl = Table(data, colWidths=[22 * mm, 16 * mm, 70 * mm, 22 * mm, 22 * mm, 22 * mm])
    tbl.setStyle(TableStyle([
        # Header
        ("BACKGROUND", (0, 0), (-1, 0), AMEN_GREEN),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, 0), 9),
        ("ALIGN", (3, 0), (-1, 0), "RIGHT"),
        ("ALIGN", (0, 0), (2, 0), "LEFT"),
        ("BOTTOMPADDING", (0, 0), (-1, 0), 8),
        ("TOPPADDING", (0, 0), (-1, 0), 8),
        # Body
        ("FONTNAME", (0, 1), (-1, -2), "Helvetica"),
        ("FONTSIZE", (0, 1), (-1, -1), 8),
        ("TEXTCOLOR", (0, 1), (-1, -1), DARK_TEXT),
        ("ALIGN", (3, 1), (-1, -1), "RIGHT"),
        ("ALIGN", (0, 1), (1, -1), "LEFT"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -2), [colors.white, BG_LIGHT]),
        ("LINEBELOW", (0, 0), (-1, -2), 0.25, BORDER),
        # Totals row
        ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
        ("BACKGROUND", (0, -1), (-1, -1), AMEN_GREEN_LIGHT),
        ("LINEABOVE", (0, -1), (-1, -1), 1, AMEN_GREEN),
        ("TOPPADDING", (0, -1), (-1, -1), 7),
        ("BOTTOMPADDING", (0, -1), (-1, -1), 7),
    ]))
    el.append(tbl)

    el += _footer_band()
    return _build_pdf(el)


def _fmt_date(iso: str) -> str:
    try:
        return datetime.fromisoformat(iso).strftime("%d/%m/%Y")
    except Exception:
        return (iso or "")[:10]


# ─────────────────────────────────────────────────────────────────
# Statement CSV
# ─────────────────────────────────────────────────────────────────

def build_statement_csv(account: dict, transactions: list[dict]) -> str:
    """Builds a UTF-8 CSV string of transactions, French headers, semicolon-separated."""
    import csv
    import io as _io

    buf = _io.StringIO()
    w = csv.writer(buf, delimiter=";", quoting=csv.QUOTE_MINIMAL)
    # BOM for Excel compatibility
    w.writerow([
        "Date", "Type", "Libellé", "Catégorie", "Débit (TND)", "Crédit (TND)", "Solde après (TND)",
    ])
    for tx in transactions:
        amt = float(tx.get("amount", 0))
        w.writerow([
            tx.get("date", ""),
            tx.get("type", ""),
            tx.get("label", ""),
            tx.get("category", ""),
            f"{abs(amt):.3f}" if amt < 0 else "",
            f"{amt:.3f}" if amt > 0 else "",
            f"{float(tx.get('balance_after', 0)):.3f}",
        ])
    # Add UTF-8 BOM so Excel renders accents correctly
    return "\ufeff" + buf.getvalue()
