"""
Rapport Complet des Modifications - MindState AI Platform
Du Jeudi 19 Mars 2026 au Vendredi 21 Mars 2026
"""

from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.colors import HexColor, white, black, Color
from reportlab.lib.units import cm, mm
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT, TA_JUSTIFY
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
    PageBreak, HRFlowable, KeepTogether, ListFlowable, ListItem,
)
from reportlab.graphics.shapes import Drawing, Rect, String, Line, Circle
from reportlab.graphics import renderPDF

# ─────────────────────────────────────────────
# COULEURS
# ─────────────────────────────────────────────
PURPLE       = HexColor("#7A1ECB")
DARK_PURPLE  = HexColor("#5B16A0")
LIGHT_PURPLE = HexColor("#F3E8FF")
VERY_LIGHT_P = HexColor("#FAF5FF")
ACCENT_PINK  = HexColor("#E73C7E")
GRAY         = HexColor("#6B7280")
LIGHT_GRAY   = HexColor("#F9FAFB")
MED_GRAY     = HexColor("#E5E7EB")
DARK_GRAY    = HexColor("#374151")
TEXT_DARK     = HexColor("#1F2937")
CODE_BG      = HexColor("#F3F4F6")
GREEN        = HexColor("#059669")
GREEN_BG     = HexColor("#ECFDF5")
GREEN_DARK   = HexColor("#065F46")
RED          = HexColor("#DC2626")
RED_BG       = HexColor("#FEF2F2")
ORANGE       = HexColor("#D97706")
ORANGE_BG    = HexColor("#FFFBEB")
BLUE         = HexColor("#2563EB")
BLUE_BG      = HexColor("#EFF6FF")
WHITE        = white

OUTPUT = r"C:\Users\HassenGARA\PycharmProjects\app\rapport_modifications_complet.pdf"
W, H = A4
MARGIN = 40
AVAIL = W - 2 * MARGIN


# ─────────────────────────────────────────────
# HEADER / FOOTER
# ─────────────────────────────────────────────
def header_footer(canvas, doc):
    canvas.saveState()
    # Header bar
    canvas.setFillColor(PURPLE)
    canvas.rect(0, H - 30, W, 30, fill=True, stroke=False)
    # Thin accent line
    canvas.setFillColor(ACCENT_PINK)
    canvas.rect(0, H - 33, W, 3, fill=True, stroke=False)
    canvas.setFillColor(WHITE)
    canvas.setFont("Helvetica-Bold", 9)
    canvas.drawString(MARGIN, H - 22, "MindState AI Platform")
    canvas.setFont("Helvetica", 8)
    canvas.drawRightString(W - MARGIN, H - 22, "Rapport de Modifications - 19-21 Mars 2026")
    # Footer
    canvas.setFillColor(LIGHT_GRAY)
    canvas.rect(0, 0, W, 26, fill=True, stroke=False)
    canvas.setStrokeColor(MED_GRAY)
    canvas.line(MARGIN, 26, W - MARGIN, 26)
    canvas.setFillColor(GRAY)
    canvas.setFont("Helvetica", 7)
    canvas.drawString(MARGIN, 10, "MindState AI - Document Confidentiel")
    canvas.drawRightString(W - MARGIN, 10, f"Page {doc.page}")
    canvas.restoreState()


# ─────────────────────────────────────────────
# STYLES
# ─────────────────────────────────────────────
def get_styles():
    base = getSampleStyleSheet()
    s = {}
    s["cover_title"] = ParagraphStyle("CoverTitle", parent=base["Title"],
        fontSize=26, leading=32, textColor=PURPLE, spaceAfter=6,
        alignment=TA_CENTER, fontName="Helvetica-Bold")
    s["cover_sub"] = ParagraphStyle("CoverSub", parent=base["Normal"],
        fontSize=13, leading=18, textColor=DARK_GRAY, spaceAfter=4, alignment=TA_CENTER)
    s["cover_date"] = ParagraphStyle("CoverDate", parent=base["Normal"],
        fontSize=11, leading=15, textColor=GRAY, spaceAfter=20, alignment=TA_CENTER)
    s["section"] = ParagraphStyle("Section", parent=base["Heading1"],
        fontSize=16, leading=22, textColor=DARK_PURPLE, spaceBefore=16,
        spaceAfter=8, fontName="Helvetica-Bold")
    s["subsection"] = ParagraphStyle("Subsection", parent=base["Heading2"],
        fontSize=12, leading=16, textColor=PURPLE, spaceBefore=12,
        spaceAfter=6, fontName="Helvetica-Bold")
    s["sub3"] = ParagraphStyle("Sub3", parent=base["Heading3"],
        fontSize=10.5, leading=14, textColor=DARK_PURPLE, spaceBefore=8,
        spaceAfter=4, fontName="Helvetica-Bold")
    s["body"] = ParagraphStyle("Body", parent=base["Normal"],
        fontSize=9.5, leading=14, textColor=TEXT_DARK, spaceAfter=5, alignment=TA_JUSTIFY)
    s["body_sm"] = ParagraphStyle("BodySm", parent=base["Normal"],
        fontSize=8.5, leading=12, textColor=TEXT_DARK, spaceAfter=3)
    s["bullet"] = ParagraphStyle("Bullet", parent=base["Normal"],
        fontSize=9.5, leading=14, textColor=TEXT_DARK, spaceAfter=3,
        leftIndent=18, bulletIndent=6)
    s["bullet2"] = ParagraphStyle("Bullet2", parent=base["Normal"],
        fontSize=9, leading=13, textColor=TEXT_DARK, spaceAfter=2,
        leftIndent=34, bulletIndent=22)
    s["code"] = ParagraphStyle("Code", parent=base["Normal"],
        fontSize=8, leading=11, textColor=HexColor("#1E293B"),
        fontName="Courier", leftIndent=12, spaceAfter=4,
        backColor=CODE_BG)
    s["file_hdr"] = ParagraphStyle("FileHdr", parent=base["Normal"],
        fontSize=9, leading=13, textColor=DARK_PURPLE, spaceBefore=8,
        spaceAfter=4, fontName="Helvetica-Bold")
    s["tbl_hdr"] = ParagraphStyle("TblHdr", parent=base["Normal"],
        fontSize=8.5, leading=12, textColor=WHITE, fontName="Helvetica-Bold")
    s["tbl_cell"] = ParagraphStyle("TblCell", parent=base["Normal"],
        fontSize=8.5, leading=12, textColor=TEXT_DARK)
    s["tbl_code"] = ParagraphStyle("TblCode", parent=base["Normal"],
        fontSize=7.5, leading=10, textColor=HexColor("#1E293B"), fontName="Courier")
    s["note"] = ParagraphStyle("Note", parent=base["Normal"],
        fontSize=9, leading=13, textColor=DARK_PURPLE, leftIndent=10,
        spaceBefore=4, spaceAfter=4)
    return s


# ─────────────────────────────────────────────
# HELPER : colored box
# ─────────────────────────────────────────────
def info_box(text, s, bg=LIGHT_PURPLE, border=PURPLE, width=None):
    w = width or AVAIL - 8
    t = Table([[Paragraph(text, s)]], colWidths=[w])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), bg),
        ("BOX", (0, 0), (-1, -1), 0.6, border),
        ("TOPPADDING", (0, 0), (-1, -1), 10),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
        ("LEFTPADDING", (0, 0), (-1, -1), 12),
        ("RIGHTPADDING", (0, 0), (-1, -1), 12),
    ]))
    return t


def status_badge(text, color):
    return f'<font color="{color}"><b>{text}</b></font>'


def code(text):
    return f'<font face="Courier" size="8">{text}</font>'


def file_table(rows, s, cw1=0.42, cw2=0.58):
    data = [[Paragraph(f'<font face="Courier" size="7">{f}</font>', s["tbl_cell"]),
             Paragraph(d, s["tbl_cell"])] for f, d in rows]
    t = Table(data, colWidths=[AVAIL * cw1, AVAIL * cw2])
    styles = [
        ("GRID", (0, 0), (-1, -1), 0.3, MED_GRAY),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]
    for i in range(len(rows)):
        if i % 2 == 0:
            styles.append(("BACKGROUND", (0, i), (-1, i), LIGHT_GRAY))
        else:
            styles.append(("BACKGROUND", (0, i), (-1, i), WHITE))
    t.setStyle(TableStyle(styles))
    return t


def section_hr():
    return HRFlowable(width="100%", thickness=0.5, color=MED_GRAY, spaceAfter=6)


def step_flow(steps, accent=PURPLE):
    """Numbered step boxes."""
    elements = []
    for num, title, desc in steps:
        row = [[
            Paragraph(f'<font color="white" size="13"><b>{num}</b></font>',
                      ParagraphStyle("SN", alignment=TA_CENTER, fontSize=13,
                                     leading=18, textColor=WHITE)),
            Paragraph(f'<b>{title}</b><br/><font size="8.5">{desc}</font>',
                      ParagraphStyle("SD", fontSize=9, leading=13, textColor=TEXT_DARK)),
        ]]
        t = Table(row, colWidths=[32, AVAIL - 48])
        t.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (0, 0), accent),
            ("BACKGROUND", (1, 0), (1, 0), LIGHT_GRAY),
            ("BOX", (0, 0), (-1, -1), 0.4, MED_GRAY),
            ("TOPPADDING", (0, 0), (-1, -1), 8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ("LEFTPADDING", (0, 0), (0, 0), 8),
            ("LEFTPADDING", (1, 0), (1, 0), 10),
            ("RIGHTPADDING", (0, 0), (-1, -1), 10),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ]))
        elements.append(t)
        elements.append(Spacer(1, 3))
    return elements


# ═══════════════════════════════════════════════════
#  MAIN BUILD
# ═══════════════════════════════════════════════════
def build():
    doc = SimpleDocTemplate(OUTPUT, pagesize=A4,
        topMargin=46, bottomMargin=38, leftMargin=MARGIN, rightMargin=MARGIN)
    s = get_styles()
    story = []

    # ──────────────────── PAGE DE COUVERTURE ────────────────────
    story.append(Spacer(1, 60))
    story.append(Paragraph("Rapport Complet des Modifications", s["cover_title"]))
    story.append(Spacer(1, 6))
    story.append(Paragraph("MindState AI Platform", s["cover_sub"]))
    story.append(Paragraph("Du Jeudi 19 Mars au Vendredi 21 Mars 2026", s["cover_date"]))
    story.append(HRFlowable(width="50%", thickness=2, color=PURPLE,
                            spaceAfter=16, spaceBefore=6, hAlign="CENTER"))

    summary = (
        "Ce document detaille l'ensemble des modifications apportees a la plateforme "
        "<b>MindState AI</b> sur la periode du 19 au 21 mars 2026. "
        "<b>Six fonctionnalites majeures</b> ont ete implementees, couvrant le backend "
        "(FastAPI, SQLAlchemy, LangChain), le frontend (React, TypeScript, Recharts) "
        "et l'infrastructure (Docker, PostgreSQL, Alembic)."
    )
    story.append(info_box(summary,
        ParagraphStyle("SumP", parent=s["body"], textColor=DARK_PURPLE, fontSize=9.5, leading=14)))
    story.append(Spacer(1, 18))

    # ── TABLE DES MATIERES ──
    story.append(Paragraph("Table des matieres", s["subsection"]))
    toc_items = [
        ("1", "Enforcement du quota LLM (HTTP 429 + blocage frontend)"),
        ("2", "Gestion de la limite costs_limit depuis l'interface /admin"),
        ("3", "Mode clair (light) par defaut pour les nouveaux utilisateurs"),
        ("4", "Rendu professionnel des graphiques (AreaChart, tooltips, gradients)"),
        ("5", "Correction de l'alignement des puces (bullet points) dans le chat"),
        ("6", "Fonction utilisateur (job_title) + contexte dans le chatbot + signature email"),
    ]
    toc_data = []
    for num, title in toc_items:
        toc_data.append([
            Paragraph(f'<font color="#7A1ECB"><b>{num}</b></font>', s["tbl_cell"]),
            Paragraph(title, s["tbl_cell"]),
        ])
    toc_table = Table(toc_data, colWidths=[24, AVAIL - 40])
    toc_table.setStyle(TableStyle([
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("LINEBELOW", (0, 0), (-1, -1), 0.3, MED_GRAY),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    story.append(toc_table)
    story.append(Spacer(1, 12))

    # ── VUE D'ENSEMBLE ──
    story.append(Paragraph("Vue d'ensemble", s["subsection"]))
    ov_header = [
        Paragraph("<b>N.</b>", s["tbl_hdr"]),
        Paragraph("<b>Fonctionnalite</b>", s["tbl_hdr"]),
        Paragraph("<b>Couche</b>", s["tbl_hdr"]),
        Paragraph("<b>Statut</b>", s["tbl_hdr"]),
    ]
    ov_rows = [
        ["1", "Enforcement quota LLM", "Backend + Frontend", status_badge("Pousse", "#059669")],
        ["2", "Limite admin (costs_limit)", "Backend + Frontend", status_badge("Pousse", "#059669")],
        ["3", "Mode clair par defaut", "Frontend", status_badge("Pousse", "#059669")],
        ["4", "Graphiques professionnels", "Frontend", status_badge("Pousse", "#059669")],
        ["5", "Alignement des puces", "Frontend", status_badge("Pousse", "#059669")],
        ["6", "Fonction utilisateur + contexte chat", "Full-stack + DB", status_badge("Pret", "#D97706")],
    ]
    ov_data = [ov_header]
    for r in ov_rows:
        ov_data.append([
            Paragraph(r[0], s["tbl_cell"]),
            Paragraph(r[1], s["tbl_cell"]),
            Paragraph(r[2], s["tbl_cell"]),
            Paragraph(r[3], s["tbl_cell"]),
        ])
    ov_table = Table(ov_data, colWidths=[24, AVAIL * 0.42, AVAIL * 0.22, AVAIL * 0.22])
    ov_styles = [
        ("BACKGROUND", (0, 0), (-1, 0), PURPLE),
        ("GRID", (0, 0), (-1, -1), 0.3, MED_GRAY),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]
    for i in range(1, len(ov_data)):
        if i % 2 == 0:
            ov_styles.append(("BACKGROUND", (0, i), (-1, i), VERY_LIGHT_P))
    ov_table.setStyle(TableStyle(ov_styles))
    story.append(ov_table)

    # ═══════════════════════════════════════════════════════════
    #  SECTION 1 - QUOTA LLM
    # ═══════════════════════════════════════════════════════════
    story.append(PageBreak())
    story.append(Paragraph("1. Enforcement du quota LLM", s["section"]))
    story.append(section_hr())

    story.append(Paragraph("1.1 Objectif", s["subsection"]))
    story.append(Paragraph(
        "Empecher un utilisateur d'envoyer des messages au chatbot lorsqu'il a atteint 100% "
        "de son quota mensuel de consommation LLM. L'approche repose sur <b>deux couches de protection</b> : "
        "une verification cote <b>backend</b> (retourne HTTP 429) et un blocage cote <b>frontend</b> "
        "(bouton d'envoi desactive).", s["body"]))

    story.append(Paragraph("1.2 Implementation backend", s["subsection"]))

    story.append(Paragraph("Fonction _check_quota()", s["sub3"]))
    story.append(Paragraph(
        f"Une nouvelle fonction {code('_check_quota(db, user_id)')} a ete ajoutee dans le fichier "
        f"{code('chat.py')}. Elle effectue les operations suivantes :", s["body"]))
    for b in [
        f"Recupere l'utilisateur depuis la table {code('users')} via SQLAlchemy",
        f"Lit la limite mensuelle {code('costs_limit')} (defaut : 5.0 USD)",
        f"Calcule la consommation du mois en cours via {code('SUM(cost_usd)')} sur la table {code('llm_usage')}",
        f"Filtre par {code('user_id')} et {code('timestamp >= debut_du_mois')}",
        f"Si {code('total_cost >= costs_limit')} : leve une {code('HTTPException(status_code=429)')}",
        "Le message d'erreur est en francais : \"Quota mensuel depasse. Contactez votre administrateur.\"",
    ]:
        story.append(Paragraph(b, s["bullet"], bulletText="\u2022"))

    story.append(Paragraph("Points d'appel", s["sub3"]))
    for b in [
        f"Dans {code('start_chat()')} : appele apres le log initial, avant la creation du workspace",
        f"Dans {code('continue_chat()')} : appele apres la verification d'ownership de la conversation",
    ]:
        story.append(Paragraph(b, s["bullet"], bulletText="\u2022"))

    story.append(Paragraph("1.3 Implementation frontend", s["subsection"]))

    story.append(Paragraph("QuotaIndicator.tsx", s["sub3"]))
    for b in [
        f"Ajout d'une prop callback {code('onQuotaChange?: (percentageUsed: number) => void')}",
        f"Appel de {code('onQuotaChange(data.percentage_used)')} dans le {code('useEffect')} apres le fetch",
        "Permet au composant parent (ChatInterface) de connaitre le pourcentage en temps reel",
    ]:
        story.append(Paragraph(b, s["bullet"], bulletText="\u2022"))

    story.append(Paragraph("ChatInterface.tsx", s["sub3"]))
    for b in [
        f"Nouveau state : {code('const [quotaExceeded, setQuotaExceeded] = useState(false)')}",
        f"Callback : {code('handleQuotaChange = (pct) => setQuotaExceeded(pct >= 100)')}",
        f"Dans {code('handleSend()')} : verification {code('if (quotaExceeded)')} avant l'envoi, affiche un message d'erreur",
        f"Le bouton Send recoit la classe CSS {code('quota-blocked')} quand le quota est atteint",
        f"Gestion de l'erreur 429 dans le catch : extraction du {code('detail')} depuis le body JSON du stream",
    ]:
        story.append(Paragraph(b, s["bullet"], bulletText="\u2022"))

    story.append(Paragraph("CSS (QuotaIndicator.css)", s["sub3"]))
    story.append(Paragraph(
        f"Classe {code('.send-btn-new.quota-blocked')} : {code('opacity: 0.4; cursor: not-allowed; pointer-events: none')}", s["bullet"], bulletText="\u2022"))

    story.append(Paragraph("1.4 Fichiers modifies", s["file_hdr"]))
    story.append(file_table([
        ("ai/.../routes/chat.py", "Ajout _check_quota() + appel dans start_chat() et continue_chat()"),
        ("ui/.../ChatInterface.tsx", "State quotaExceeded, handleQuotaChange, blocage dans handleSend()"),
        ("ui/.../QuotaIndicator.tsx", "Prop onQuotaChange callback vers le parent"),
        ("ui/.../QuotaIndicator.css", "Style .send-btn-new.quota-blocked (opacity, cursor)"),
        ("ui/src/api/agents.ts", "Extraction detail depuis reponse 429 en mode streaming"),
    ], s))

    # ═══════════════════════════════════════════════════════════
    #  SECTION 2 - ADMIN COSTS_LIMIT
    # ═══════════════════════════════════════════════════════════
    story.append(Spacer(1, 10))
    story.append(Paragraph("2. Gestion de la limite depuis /admin", s["section"]))
    story.append(section_hr())

    story.append(Paragraph("2.1 Objectif", s["subsection"]))
    story.append(Paragraph(
        f"Permettre a l'administrateur de modifier la limite de consommation mensuelle "
        f"({code('costs_limit')}) par utilisateur directement depuis l'interface {code('/admin')}. "
        f"Cela permet de debloquer un utilisateur qui a atteint son quota sans intervention technique.", s["body"]))

    story.append(Paragraph("2.2 Modifications backend", s["subsection"]))
    for b in [
        f"<b>Schema</b> : ajout de {code('costs_limit: float | None = None')} dans {code('AdminUpdateUser')} (Pydantic)",
        f"<b>Serialisation</b> : {code('serialize_user()')} retourne desormais {code('costs_limit')} (defaut 5.0) et {code('costs')} (defaut 0.0)",
        f"<b>Endpoint PUT /users/{{id}}</b> : si {code('payload.costs_limit is not None')}, met a jour {code('record.costs_limit')} et commit",
    ]:
        story.append(Paragraph(b, s["bullet"], bulletText="\u2022"))

    story.append(Paragraph("2.3 Modifications frontend", s["subsection"]))
    for b in [
        f"<b>Interface User</b> ({code('types.ts')}) : ajout de {code('costs_limit?: number')} et {code('costs?: number')}",
        f"<b>Payload API</b> ({code('api/users.ts')}) : ajout de {code('costs_limit?: number')} dans {code('AdminUpdateUserPayload')}",
        f"<b>AdminDashboard.tsx</b> :",
    ]:
        story.append(Paragraph(b, s["bullet"], bulletText="\u2022"))
    for b in [
        f"Chargement de {code('costs_limit')} dans {code('handleEditUser()')} (defaut 5)",
        "Champ input numerique \"Limite mensuelle (USD)\" dans le modal d'edition (type=number, step=0.5, min=0)",
        f"Envoi de {code('costs_limit')} dans le payload de {code('handleUpdateUser()')}",
    ]:
        story.append(Paragraph(b, s["bullet2"], bulletText="\u25E6"))

    story.append(Paragraph("2.4 Cycle complet", s["subsection"]))
    story.append(info_box(
        "1. L'utilisateur atteint 100% de son quota -> message bloque (HTTP 429 + bouton grise)<br/>"
        "2. L'administrateur va sur /admin -> edite l'utilisateur -> augmente la limite<br/>"
        "3. L'utilisateur peut de nouveau envoyer des messages immediatement",
        ParagraphStyle("Cycle", parent=s["body"], fontSize=9, leading=14, textColor=GREEN_DARK),
        bg=GREEN_BG, border=GREEN))

    story.append(Paragraph("2.5 Fichiers modifies", s["file_hdr"]))
    story.append(file_table([
        ("ai/.../schema/users.py", "Ajout costs_limit au schema AdminUpdateUser"),
        ("ai/.../routes/users.py", "Serialisation costs_limit/costs + update dans update_user()"),
        ("ui/src/types.ts", "Ajout costs_limit et costs a l'interface User"),
        ("ui/src/api/users.ts", "Ajout costs_limit au AdminUpdateUserPayload"),
        ("ui/.../AdminDashboard.tsx", "Champ editable dans le modal d'edition utilisateur"),
    ], s))

    # ═══════════════════════════════════════════════════════════
    #  SECTION 3 - LIGHT MODE
    # ═══════════════════════════════════════════════════════════
    story.append(PageBreak())
    story.append(Paragraph("3. Mode clair par defaut", s["section"]))
    story.append(section_hr())

    story.append(Paragraph("3.1 Probleme", s["subsection"]))
    story.append(Paragraph(
        "Les nouveaux utilisateurs dont le systeme d'exploitation etait configure en mode sombre "
        "(dark mode) voyaient automatiquement l'interface en dark mode des leur premiere connexion. "
        "Le comportement souhaite est que <b>tous les nouveaux utilisateurs</b> demarrent en mode clair (light), "
        "independamment de la preference de leur OS.", s["body"]))

    story.append(Paragraph("3.2 Solution", s["subsection"]))
    for b in [
        f"Suppression de la detection de la preference OS via {code('window.matchMedia(\"prefers-color-scheme: dark\")')}",
        f"Suppression du listener {code('MediaQueryList.addEventListener(\"change\", ...)')} qui reagissait aux changements de preference OS",
        f"Le hook {code('useTheme.ts')} retourne desormais toujours {code('\"light\"')} comme valeur par defaut",
        f"Les utilisateurs existants conservent leur preference stockee dans {code('localStorage')}",
        "Seuls les nouveaux utilisateurs (sans preference sauvegardee) sont affectes",
    ]:
        story.append(Paragraph(b, s["bullet"], bulletText="\u2022"))

    story.append(Paragraph("3.3 Fichier modifie", s["file_hdr"]))
    story.append(file_table([
        ("ui/src/hooks/useTheme.ts", "Suppression matchMedia + defaut 'light' au lieu de detecter l'OS"),
    ], s))

    story.append(Paragraph("3.4 Commit", s["sub3"]))
    story.append(Paragraph(f"Commit : {code('04c148e3')} - pousse sur la branche principale.", s["body"]))

    # ═══════════════════════════════════════════════════════════
    #  SECTION 4 - CHARTS
    # ═══════════════════════════════════════════════════════════
    story.append(Spacer(1, 10))
    story.append(Paragraph("4. Graphiques professionnels", s["section"]))
    story.append(section_hr())

    story.append(Paragraph("4.1 Objectif", s["subsection"]))
    story.append(Paragraph(
        "Passer d'un rendu basique des graphiques (LineChart simple, tooltip par defaut, pas de formatage) "
        "a un rendu de niveau professionnel avec gradients, tooltips personnalises et formatage numerique intelligent.", s["body"]))

    story.append(Paragraph("4.2 Composants remplaces / ajoutes", s["subsection"]))

    story.append(Paragraph("AreaChart avec gradients SVG", s["sub3"]))
    for b in [
        f"Remplacement de {code('LineChart')} par {code('AreaChart')} (bibliotheque Recharts)",
        f"Ajout de definitions SVG {code('<defs><linearGradient>')} pour chaque serie de donnees",
        f"Remplissage en degrade du haut vers le bas (opacite 0.3 -> 0.05) avec {code('fill=\"url(#gradient-N)\"')}",
        "Effet visuel : les zones sous les courbes sont colorees avec un degrade subtil",
    ]:
        story.append(Paragraph(b, s["bullet"], bulletText="\u2022"))

    story.append(Paragraph("CustomTooltip et PieTooltip", s["sub3"]))
    for b in [
        "Composants React personnalises pour les infobulles au survol",
        f"Style glassmorphism : {code('backdrop-filter: blur(8px)')}, fond semi-transparent, coins arrondis",
        f"Classe CSS {code('.chart-tooltip-pro')} avec ombre portee et bordure subtile",
        "Affichage : label en gras, valeurs formatees avec pastille de couleur correspondante",
    ]:
        story.append(Paragraph(b, s["bullet"], bulletText="\u2022"))

    story.append(Paragraph("formatNumber() helper", s["sub3"]))
    for b in [
        "Formatage intelligent des grands nombres pour les axes et tooltips",
        f"Exemples : 1 500 -> {code('1.5K')}, 2 000 000 -> {code('2M')}, 1 500 000 000 -> {code('1.5B')}",
        "Les petits nombres restent affiches normalement",
    ]:
        story.append(Paragraph(b, s["bullet"], bulletText="\u2022"))

    story.append(Paragraph("renderPieLabel", s["sub3"]))
    story.append(Paragraph(
        "Labels personnalises sur les secteurs du PieChart, affiches a l'exterieur du graphique "
        "avec le nom de la categorie et la valeur formatee.", s["body"]))

    story.append(Paragraph("4.3 Palette de couleurs", s["subsection"]))
    colors_data = [
        [Paragraph("<b>Variable</b>", s["tbl_hdr"]), Paragraph("<b>Couleurs</b>", s["tbl_hdr"])],
        [Paragraph("CHART_COLORS", s["tbl_cell"]),
         Paragraph(f"{code('#E73C7E')} {code('#C471ED')} {code('#A855F7')} {code('#8B5CF6')} {code('#7C3AED')} {code('#6366F1')}", s["tbl_cell"])],
        [Paragraph("--primary-purple", s["tbl_cell"]),
         Paragraph(code("#7A1ECB"), s["tbl_cell"])],
    ]
    ct = Table(colors_data, colWidths=[AVAIL * 0.3, AVAIL * 0.7])
    ct.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), PURPLE),
        ("GRID", (0, 0), (-1, -1), 0.3, MED_GRAY),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]))
    story.append(ct)

    story.append(Paragraph("4.4 Support dark mode", s["subsection"]))
    for b in [
        f"Styles dark mode ajoutes dans {code('dark-mode-overrides.css')}",
        "Axes, grilles et labels adaptes aux fonds sombres",
        f"Tooltip dark : {code('background: rgba(30,30,30,0.95)')} avec texte clair",
    ]:
        story.append(Paragraph(b, s["bullet"], bulletText="\u2022"))

    story.append(Paragraph("4.5 Fichiers modifies", s["file_hdr"]))
    story.append(file_table([
        ("ui/.../ChatInterface.tsx", "Remplacement ChartRenderer par AreaChart + CustomTooltip + PieTooltip + formatNumber + renderPieLabel"),
        ("ui/.../ChatInterface.css", "Styles .chart-tooltip-pro, .chart-container-modern, .chart-tooltip-row, .chart-tooltip-dot"),
        ("ui/src/dark-mode-overrides.css", "Dark mode pour axes recharts, grilles, labels, tooltips"),
    ], s))

    # ═══════════════════════════════════════════════════════════
    #  SECTION 5 - BULLETS
    # ═══════════════════════════════════════════════════════════
    story.append(PageBreak())
    story.append(Paragraph("5. Correction de l'alignement des puces", s["section"]))
    story.append(section_hr())

    story.append(Paragraph("5.1 Probleme", s["subsection"]))
    story.append(Paragraph(
        "Les puces dans les reponses du chatbot etaient visuellement \"collees\" au debut du texte, "
        "sans espacement suffisant entre le caractere de la puce et le premier mot. Le probleme provenait "
        "de <b>deux sources distinctes</b>.", s["body"]))

    story.append(Paragraph("Source 1 : ReactMarkdown principal sans composants personnalises", s["sub3"]))
    story.append(Paragraph(
        f"Le fichier {code('ChatInterface.tsx')} contenait <b>deux instances</b> de {code('<ReactMarkdown>')} : "
        f"une dans {code('renderTextWithInterleavedCharts()')} (qui avait deja des composants personnalises "
        f"pour les listes) et une <b>principale</b> (ligne ~4208) qui n'en avait pas. Les messages de l'assistant "
        f"passaient par la seconde instance, sans personnalisation des {code('ul/ol/li')}.", s["body"]))

    story.append(Paragraph("Source 2 : CSS avec double puce", s["sub3"]))
    story.append(Paragraph(
        f"Le CSS de fallback appliquait {code('list-style-type: disc')} (puce native du navigateur) "
        f"en meme temps que le pseudo-element {code('::before')} avec {code('content: \"')}\\u2022{code('\"')} "
        f"generait une deuxieme puce. Resultat : deux puces superposees et un espacement incorrect.", s["body"]))

    story.append(Paragraph("5.2 Corrections apportees", s["subsection"]))

    story.append(Paragraph("Composants ReactMarkdown", s["sub3"]))
    for b in [
        f"Ajout de composants personnalises au ReactMarkdown <b>principal</b> (ligne ~4242) : "
        f"{code('ul')}, {code('ol')}, {code('li')}, {code('blockquote')}, {code('h1')}, {code('h2')}, {code('h3')}, {code('hr')}, {code('strong')}",
        f"Chaque {code('ul')} recoit la classe {code('.ul-modern')}, chaque {code('li')} recoit {code('.list-item-modern')}",
        "Les deux instances de ReactMarkdown partagent desormais les memes composants personnalises",
    ]:
        story.append(Paragraph(b, s["bullet"], bulletText="\u2022"))

    story.append(Paragraph("CSS des puces", s["sub3"]))
    for b in [
        f"{code('.ul-modern')} : {code('list-style-type: none !important; padding-left: 0 !important')}",
        f"{code('.ul-modern > .list-item-modern')} : {code('position: relative; padding-left: 1.5em')}",
        f"Pseudo-element {code('::before')} : {code('content: \"')}\\u2022{code('\"; position: absolute; left: 0.15em; color: #7C3AED; font-size: 1.3em; font-weight: bold')}",
        f"Deuxieme niveau : {code('content: \"')}\\u25E6{code('\"')} (cercle ouvert), couleur {code('#a78bfa')}, taille {code('1.2em')}",
    ]:
        story.append(Paragraph(b, s["bullet"], bulletText="\u2022"))

    story.append(Paragraph("5.3 Avant / Apres", s["subsection"]))
    ba_data = [
        [Paragraph("<b>Avant</b>", s["tbl_hdr"]), Paragraph("<b>Apres</b>", s["tbl_hdr"])],
        [Paragraph("Puce native + ::before = double puce", s["tbl_cell"]),
         Paragraph("Une seule puce violette via ::before", s["tbl_cell"])],
        [Paragraph("Puce collee au texte (padding ~5px)", s["tbl_cell"]),
         Paragraph("Espacement 1.5em entre puce et texte", s["tbl_cell"])],
        [Paragraph("Pas de style pour les sous-listes", s["tbl_cell"]),
         Paragraph("Sous-puces cerclees en violet clair", s["tbl_cell"])],
        [Paragraph("ReactMarkdown principal sans composants", s["tbl_cell"]),
         Paragraph("Composants personnalises sur les 2 instances", s["tbl_cell"])],
    ]
    ba_table = Table(ba_data, colWidths=[AVAIL * 0.5, AVAIL * 0.5])
    ba_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), PURPLE),
        ("BACKGROUND", (0, 1), (0, -1), RED_BG),
        ("BACKGROUND", (1, 1), (1, -1), GREEN_BG),
        ("GRID", (0, 0), (-1, -1), 0.3, MED_GRAY),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]))
    story.append(ba_table)

    story.append(Paragraph("5.4 Fichiers modifies", s["file_hdr"]))
    story.append(file_table([
        ("ui/.../ChatInterface.tsx", "Ajout composants ul/ol/li/blockquote/h1-h3/hr/strong au ReactMarkdown principal"),
        ("ui/.../ChatInterface.css", "CSS .ul-modern, .list-item-modern, ::before avec positionnement absolu"),
    ], s))

    # ═══════════════════════════════════════════════════════════
    #  SECTION 6 - JOB TITLE + CONTEXTE
    # ═══════════════════════════════════════════════════════════
    story.append(Spacer(1, 10))
    story.append(Paragraph("6. Fonction utilisateur + contexte chat + signature email", s["section"]))
    story.append(section_hr())

    story.append(Paragraph("6.1 Objectif", s["subsection"]))
    story.append(Paragraph(
        "Trois besoins lies :<br/>"
        "<b>a)</b> Permettre a l'utilisateur de saisir sa fonction/titre de poste (CEO, CFO, etc.) dans son profil.<br/>"
        "<b>b)</b> Injecter le nom, prenom et fonction dans le system prompt du LLM pour que le chatbot "
        "connaisse l'identite de son interlocuteur.<br/>"
        "<b>c)</b> Utiliser la fonction (et non le role systeme) dans la signature des emails envoyes par le chatbot, "
        "et remplacer les emojis par des labels textuels professionnels.", s["body"]))

    # 6a
    story.append(Paragraph("6.2 Champ job_title dans la base de donnees", s["subsection"]))
    for b in [
        f"Ajout de la colonne {code('job_title = Column(String, nullable=True)')} dans {code('UserModel')} (table {code('users')})",
        f"Migration Alembic creee : {code('a1b2c3d4e5f6_add_job_title_to_users.py')}",
        f"Colonne ajoutee en direct sur la base de dev via {code('ALTER TABLE users ADD COLUMN IF NOT EXISTS job_title VARCHAR')}",
    ]:
        story.append(Paragraph(b, s["bullet"], bulletText="\u2022"))

    story.append(Paragraph("6.3 API backend", s["subsection"]))
    for b in [
        f"<b>Schema Pydantic</b> : {code('job_title: str | None = None')} ajoute dans {code('AdminUpdateUser')} et {code('UserOut')}",
        f"<b>Serialisation</b> : {code('serialize_user()')} retourne {code('\"job_title\": record.job_title or \"\"')}",
        f"<b>Self-update</b> : {code('update_own_profile()')} gere {code('payload.job_title')} (l'utilisateur modifie sa propre fonction)",
        f"<b>Admin-update</b> : {code('update_user()')} gere egalement {code('payload.job_title')} (l'admin peut modifier la fonction)",
    ]:
        story.append(Paragraph(b, s["bullet"], bulletText="\u2022"))

    # 6b
    story.append(Paragraph("6.4 Injection du contexte utilisateur dans le chatbot", s["subsection"]))
    story.append(Paragraph(
        "Avant cette modification, le LLM ne connaissait <b>pas l'identite</b> de l'utilisateur. "
        "Il ne pouvait pas personnaliser ses reponses ni signer correctement les emails.", s["body"]))

    story.append(Paragraph("Chaine de propagation du contexte", s["sub3"]))
    story.extend(step_flow([
        ("1", "_resolve_sender_context()", f"Charge {code('job_title')}, {code('first_name')}, {code('last_name')}, {code('email')} depuis la table users"),
        ("2", "set_sender_context()", f"Stocke le contexte dans des {code('contextvars')} pour les outils (email, etc.)"),
        ("3", "create_agent_instance()", f"Recoit {code('sender_info')} comme nouveau parametre et le propage"),
        ("4", "create_generic_agent()", f"Passe {code('sender_info')} a {code('build_system_prompt()')}"),
        ("5", "build_system_prompt()", "Injecte une section 'Current User Context' dans le prompt systeme"),
    ]))

    story.append(Paragraph("Contenu injecte dans le prompt", s["sub3"]))
    story.append(info_box(
        "<b>## Current User Context</b><br/>"
        "- Name: Hassen GARA<br/>"
        "- Title/Function: CEO<br/>"
        "- Email: hassen@mindstate.tech<br/><br/>"
        "Use this information when addressing the user, drafting emails on their behalf, "
        "or when context about the sender is needed. Sign emails with their real name and title.",
        ParagraphStyle("PromptEx", parent=s["body"], fontSize=8.5, leading=12,
                       textColor=HexColor("#1E293B"), fontName="Courier"),
        bg=CODE_BG, border=GRAY))

    story.append(Paragraph("Changement cle : ordre d'execution", s["sub3"]))
    story.append(Paragraph(
        f"<b>Avant</b> : le sender_info etait resolu <b>apres</b> la creation de l'agent "
        f"(etape 8 puis 7 dans le code). Le prompt ne contenait pas de contexte utilisateur.<br/>"
        f"<b>Apres</b> : le sender_info est resolu en <b>etape 7</b> (avant l'agent, etape 8), "
        f"ce qui permet de l'injecter dans le system prompt.", s["body"]))

    # 6c
    story.append(PageBreak())
    story.append(Paragraph("6.5 Signature email professionnelle", s["subsection"]))

    story.append(Paragraph("Remplacement du role par la fonction", s["sub3"]))
    ba2_data = [
        [Paragraph("<b>Avant</b>", s["tbl_hdr"]), Paragraph("<b>Apres</b>", s["tbl_hdr"])],
        [Paragraph(f"Affiche le role systeme : {code('Admin')}, {code('User')}", s["tbl_cell"]),
         Paragraph(f"Affiche la fonction : {code('CEO')}, {code('Directeur Commercial')}", s["tbl_cell"])],
        [Paragraph(f"{code('sender_info.get(\"role\") or \"MindState Agent\"')}", s["tbl_code"]),
         Paragraph(f"{code('sender_info.get(\"job_title\") or \"MindState AI\"')}", s["tbl_code"])],
    ]
    ba2 = Table(ba2_data, colWidths=[AVAIL * 0.5, AVAIL * 0.5])
    ba2.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), PURPLE),
        ("BACKGROUND", (0, 1), (0, -1), RED_BG),
        ("BACKGROUND", (1, 1), (1, -1), GREEN_BG),
        ("GRID", (0, 0), (-1, -1), 0.3, MED_GRAY),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]))
    story.append(ba2)

    story.append(Spacer(1, 6))
    story.append(Paragraph("Remplacement des emojis par des labels textuels", s["sub3"]))
    emoji_data = [
        [Paragraph("<b>Avant (emoji)</b>", s["tbl_hdr"]),
         Paragraph("<b>Apres (label)</b>", s["tbl_hdr"]),
         Paragraph("<b>Usage</b>", s["tbl_hdr"])],
        [Paragraph(code("&amp;#9993; (enveloppe)"), s["tbl_cell"]),
         Paragraph(code("Email:"), s["tbl_cell"]),
         Paragraph("Adresse email", s["tbl_cell"])],
        [Paragraph(code("&amp;#128279; (lien)"), s["tbl_cell"]),
         Paragraph(code("Web:"), s["tbl_cell"]),
         Paragraph("Site web", s["tbl_cell"])],
        [Paragraph(code("&amp;#128205; (epingle)"), s["tbl_cell"]),
         Paragraph(code("Adresse:"), s["tbl_cell"]),
         Paragraph("Adresse physique", s["tbl_cell"])],
        [Paragraph(code("&amp;#9742; (telephone)"), s["tbl_cell"]),
         Paragraph(code("Tel:"), s["tbl_cell"]),
         Paragraph("Numero de telephone", s["tbl_cell"])],
    ]
    em_table = Table(emoji_data, colWidths=[AVAIL * 0.33, AVAIL * 0.28, AVAIL * 0.39])
    em_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), PURPLE),
        ("GRID", (0, 0), (-1, -1), 0.3, MED_GRAY),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("BACKGROUND", (0, 1), (-1, 1), LIGHT_GRAY),
        ("BACKGROUND", (0, 3), (-1, 3), LIGHT_GRAY),
    ]))
    story.append(em_table)

    # 6d Frontend
    story.append(Spacer(1, 6))
    story.append(Paragraph("6.6 Champ Fonction dans la page Profil (frontend)", s["subsection"]))
    for b in [
        f"Nouveau state : {code('const [jobTitle, setJobTitle] = useState(\"\")')}",
        f"Chargement : {code('setJobTitle(data?.job_title || \"\")')} dans {code('loadProfile()')}",
        f"Input texte avec placeholder contextuel (ex: \"CEO, CFO, Directeur Commercial...\")",
        f"Sauvegarde : {code('job_title: jobTitle')} inclus dans l'appel {code('updateOwnProfile()')}",
    ]:
        story.append(Paragraph(b, s["bullet"], bulletText="\u2022"))

    story.append(Paragraph("Traductions i18n (4 langues)", s["sub3"]))
    i18n_data = [
        [Paragraph("<b>Langue</b>", s["tbl_hdr"]),
         Paragraph("<b>Label</b>", s["tbl_hdr"]),
         Paragraph("<b>Placeholder</b>", s["tbl_hdr"])],
        [Paragraph("Francais", s["tbl_cell"]),
         Paragraph("Fonction / Titre", s["tbl_cell"]),
         Paragraph("ex: CEO, CFO, Directeur Commercial...", s["tbl_cell"])],
        [Paragraph("English", s["tbl_cell"]),
         Paragraph("Job Title / Function", s["tbl_cell"]),
         Paragraph("e.g. CEO, CFO, Sales Director...", s["tbl_cell"])],
        [Paragraph("Espanol", s["tbl_cell"]),
         Paragraph("Cargo / Funcion", s["tbl_cell"]),
         Paragraph("ej: CEO, CFO, Director Comercial...", s["tbl_cell"])],
        [Paragraph("Deutsch", s["tbl_cell"]),
         Paragraph("Funktion / Titel", s["tbl_cell"]),
         Paragraph("z.B. CEO, CFO, Vertriebsleiter...", s["tbl_cell"])],
    ]
    i18n_table = Table(i18n_data, colWidths=[AVAIL * 0.2, AVAIL * 0.3, AVAIL * 0.5])
    i18n_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), PURPLE),
        ("GRID", (0, 0), (-1, -1), 0.3, MED_GRAY),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("BACKGROUND", (0, 1), (-1, 1), LIGHT_GRAY),
        ("BACKGROUND", (0, 3), (-1, 3), LIGHT_GRAY),
    ]))
    story.append(i18n_table)

    story.append(Paragraph("6.7 Tous les fichiers modifies (section 6)", s["file_hdr"]))
    story.append(file_table([
        ("ai/.../db/models.py", "Ajout colonne job_title (String, nullable) dans UserModel"),
        ("ai/.../schema/users.py", "job_title dans AdminUpdateUser et UserOut"),
        ("ai/.../routes/users.py", "Serialisation + update dans update_own_profile() et update_user()"),
        ("ai/.../routes/chat.py", "job_title dans sender_info + resolution avant creation agent"),
        ("ai/.../chat_service_v2.py", "Parametre sender_info dans create_agent_instance()"),
        ("ai/.../services/agent.py", "Parametre sender_info dans create_generic_agent()"),
        ("ai/.../prompt.py", "Section 'Current User Context' injectee dans build_system_prompt()"),
        ("ai/.../graph_mail_service.py", "job_title remplace role dans la signature + Tel: label"),
        ("ai/.../email_signature.html", "Labels textuels (Email:, Web:, Adresse:) au lieu d'emojis"),
        ("ai/migrations/versions/...", "Migration Alembic pour ajouter la colonne job_title"),
        ("ui/src/types.ts", "job_title ajoute a l'interface User"),
        ("ui/src/api/users.ts", "job_title dans AdminUpdateUserPayload"),
        ("ui/.../ProfilePage.tsx", "Champ Fonction/Titre editable avec i18n 4 langues"),
    ], s, 0.38, 0.62))

    # ═══════════════════════════════════════════════════════════
    #  ARCHITECTURE GLOBALE
    # ═══════════════════════════════════════════════════════════
    story.append(PageBreak())
    story.append(Paragraph("Architecture : flux du contexte utilisateur", s["section"]))
    story.append(section_hr())
    story.append(Paragraph(
        "Schema complet du flux de donnees pour la fonctionnalite de contexte utilisateur, "
        "de la saisie dans le profil jusqu'a l'utilisation dans le chat et les emails.", s["body"]))
    story.extend(step_flow([
        ("1", "Saisie dans /profile",
         "L'utilisateur saisit sa fonction (CEO, CFO...) dans le champ 'Fonction / Titre' de la page profil"),
        ("2", "Sauvegarde en base",
         f"PUT /users/{{id}}/profile -> {code('record.job_title = payload.job_title')} -> {code('db.commit()')}"),
        ("3", "Resolution du contexte",
         f"{code('_resolve_sender_context()')} charge les infos depuis la table {code('users')} (nom, email, job_title)"),
        ("4", "Injection dans le prompt",
         f"{code('build_system_prompt()')} ajoute une section 'Current User Context' avec nom, titre et email"),
        ("5", "Chat personnalise",
         "Le LLM connait l'identite de l'utilisateur et peut adapter son ton, ses reponses et ses signatures"),
        ("6", "Emails professionnels",
         f"La signature email affiche la fonction reelle ({code('CEO')}) au lieu du role systeme ({code('admin')})"),
    ], PURPLE))

    story.append(Spacer(1, 12))
    story.append(Paragraph("Architecture : flux du quota LLM", s["section"]))
    story.append(section_hr())
    story.extend(step_flow([
        ("1", "Consommation LLM",
         f"Chaque appel LLM enregistre son cout dans la table {code('llm_usage')} (user_id, cost_usd, timestamp)"),
        ("2", "Affichage quota",
         f"{code('QuotaIndicator')} affiche le pourcentage consomme et remonte {code('onQuotaChange')} au parent"),
        ("3", "Blocage frontend",
         "Si quota >= 100%, le bouton Send est desactive (grise, not-allowed) et handleSend() refuse l'envoi"),
        ("4", "Blocage backend",
         f"{code('_check_quota()')} verifie SUM(cost_usd) vs costs_limit et retourne HTTP 429 si depasse"),
        ("5", "Deblocage admin",
         "L'administrateur modifie costs_limit depuis /admin -> l'utilisateur est debloque immediatement"),
    ], ACCENT_PINK))

    # ═══════════════════════════════════════════════════════════
    #  RECAPITULATIF
    # ═══════════════════════════════════════════════════════════
    story.append(PageBreak())
    story.append(Paragraph("Recapitulatif general", s["section"]))
    story.append(section_hr())

    stats = [
        [Paragraph("<b>Metrique</b>", s["tbl_hdr"]),
         Paragraph("<b>Valeur</b>", s["tbl_hdr"])],
        [Paragraph("Fonctionnalites implementees", s["tbl_cell"]),
         Paragraph("<b>6</b>", s["tbl_cell"])],
        [Paragraph("Fichiers backend modifies", s["tbl_cell"]),
         Paragraph("<b>13</b>", s["tbl_cell"])],
        [Paragraph("Fichiers frontend modifies", s["tbl_cell"]),
         Paragraph("<b>11</b>", s["tbl_cell"])],
        [Paragraph("Migrations de base de donnees", s["tbl_cell"]),
         Paragraph("<b>1</b> (ajout colonne job_title)", s["tbl_cell"])],
        [Paragraph("Langues supportees (i18n profil)", s["tbl_cell"]),
         Paragraph("<b>4</b> (Francais, English, Espanol, Deutsch)", s["tbl_cell"])],
        [Paragraph("Commits pousses", s["tbl_cell"]),
         Paragraph("<b>5+</b>", s["tbl_cell"])],
        [Paragraph("Couches modifiees", s["tbl_cell"]),
         Paragraph("Database, Backend API, System Prompt, Email Service, Frontend UI, CSS", s["tbl_cell"])],
        [Paragraph("Commande de build", s["tbl_cell"]),
         Paragraph(code("docker compose -f infra/dev/docker-compose.yml up -d --build ui ai"), s["tbl_cell"])],
    ]
    st = Table(stats, colWidths=[AVAIL * 0.42, AVAIL * 0.58])
    st_styles = [
        ("BACKGROUND", (0, 0), (-1, 0), PURPLE),
        ("GRID", (0, 0), (-1, -1), 0.3, MED_GRAY),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]
    for i in range(1, len(stats)):
        if i % 2 == 0:
            st_styles.append(("BACKGROUND", (0, i), (-1, i), VERY_LIGHT_P))
    st.setStyle(TableStyle(st_styles))
    story.append(st)

    story.append(Spacer(1, 16))
    story.append(Paragraph("Technologies utilisees", s["subsection"]))
    techs = [
        ("<b>Backend</b>", "Python 3.11, FastAPI, SQLAlchemy ORM, Alembic (migrations), LangChain (agents IA)"),
        ("<b>Base de donnees</b>", "PostgreSQL (via Docker), table users, llm_usage, conversations"),
        ("<b>Frontend</b>", "React 18, TypeScript, Recharts (graphiques), ReactMarkdown, CSS3"),
        ("<b>Infrastructure</b>", "Docker Compose, Nginx (reverse proxy), MinIO (stockage objets), Keycloak (auth)"),
        ("<b>APIs LLM</b>", "OpenAI (GPT-4), Anthropic (Claude), Google AI (Gemini) - via LangChain"),
        ("<b>Email</b>", "Microsoft Graph API (envoi via OAuth2), templates HTML (signature)"),
        ("<b>Outils</b>", "Git, Docker, Alembic, npm/Vite (build frontend)"),
    ]
    for label, desc in techs:
        story.append(Paragraph(f"{label} : {desc}", s["bullet"], bulletText="\u2022"))

    story.append(Spacer(1, 16))

    # Liste complete des fichiers
    story.append(Paragraph("Liste complete de tous les fichiers modifies", s["subsection"]))

    all_files = [
        ("Backend - Routes et logique", [
            "ai/src/generic_agents/api/routes/chat.py",
            "ai/src/platform_core/api/routes/users.py",
            "ai/src/platform_core/api/schema/users.py",
        ]),
        ("Backend - Services et outils", [
            "ai/src/generic_agents/services/agent.py",
            "ai/src/generic_agents/services/chat_service_v2.py",
            "ai/src/generic_agents/services/graph_mail_service.py",
            "ai/src/generic_agents/prompt.py",
            "ai/src/generic_agents/tools/email_tool.py",
        ]),
        ("Backend - Modeles et migrations", [
            "ai/src/platform_core/db/models.py",
            "ai/migrations/versions/a1b2c3d4e5f6_add_job_title_to_users.py",
        ]),
        ("Backend - Templates", [
            "ai/src/generic_agents/templates/email_signature.html",
        ]),
        ("Frontend - Types et API", [
            "ui/src/types.ts",
            "ui/src/api/users.ts",
            "ui/src/api/agents.ts",
        ]),
        ("Frontend - Composants", [
            "ui/src/components/Conversation/ChatInterface.tsx",
            "ui/src/components/Conversation/QuotaIndicator.tsx",
            "ui/src/components/Admin/AdminDashboard.tsx",
            "ui/src/components/Profile/ProfilePage.tsx",
        ]),
        ("Frontend - Styles", [
            "ui/src/components/Conversation/ChatInterface.css",
            "ui/src/components/Conversation/QuotaIndicator.css",
            "ui/src/dark-mode-overrides.css",
            "ui/src/hooks/useTheme.ts",
        ]),
    ]
    for cat_title, files in all_files:
        story.append(Paragraph(f"<b>{cat_title}</b>", ParagraphStyle("CatT",
            parent=s["body"], fontSize=9, spaceBefore=6, spaceAfter=2, textColor=DARK_PURPLE)))
        for f in files:
            story.append(Paragraph(f'<font face="Courier" size="7.5">{f}</font>',
                ParagraphStyle("FileItem", parent=s["body"], fontSize=7.5,
                    leftIndent=14, spaceAfter=1, textColor=TEXT_DARK)))

    # FIN
    story.append(Spacer(1, 30))
    story.append(HRFlowable(width="40%", thickness=1, color=PURPLE,
                            spaceAfter=8, spaceBefore=8, hAlign="CENTER"))
    story.append(Paragraph("Fin du rapport", ParagraphStyle("End",
        parent=s["body"], alignment=TA_CENTER, textColor=GRAY, fontSize=10)))

    # BUILD
    doc.build(story, onFirstPage=header_footer, onLaterPages=header_footer)
    print(f"PDF genere avec succes : {OUTPUT}")
    print(f"Nombre de pages : {doc.page}")


if __name__ == "__main__":
    build()
