"""Generate PDF report for ALL development session changes (Wed-Fri)."""
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.colors import HexColor, white, black
from reportlab.lib.units import cm, mm
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_JUSTIFY
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
    PageBreak, HRFlowable, KeepTogether
)

# Colors
PURPLE = HexColor("#7A1ECB")
DARK_PURPLE = HexColor("#5B16A0")
LIGHT_PURPLE = HexColor("#F3E8FF")
ACCENT = HexColor("#E73C7E")
GRAY = HexColor("#6B7280")
LIGHT_GRAY = HexColor("#F9FAFB")
BORDER_GRAY = HexColor("#E5E7EB")
TEXT_DARK = HexColor("#1F2937")
CODE_BG = HexColor("#F3F4F6")
GREEN = HexColor("#059669")
GREEN_BG = HexColor("#F0FDF4")
RED_BG = HexColor("#FEF2F2")
ORANGE = HexColor("#D97706")
ORANGE_BG = HexColor("#FFFBEB")

OUTPUT_PATH = r"C:\Users\HassenGARA\PycharmProjects\app\rapport_modifications_session.pdf"


def header_footer(canvas, doc):
    canvas.saveState()
    w, h = A4
    canvas.setFillColor(PURPLE)
    canvas.rect(0, h - 28, w, 28, fill=True, stroke=False)
    canvas.setFillColor(white)
    canvas.setFont("Helvetica-Bold", 9)
    canvas.drawString(20, h - 20, "MindState AI Platform")
    canvas.setFont("Helvetica", 8)
    canvas.drawRightString(w - 20, h - 20, "Rapport Complet des Modifications - Mars 2026")
    canvas.setFillColor(BORDER_GRAY)
    canvas.rect(0, 0, w, 24, fill=True, stroke=False)
    canvas.setFillColor(GRAY)
    canvas.setFont("Helvetica", 7)
    canvas.drawString(20, 9, "MindState AI - Confidentiel")
    canvas.drawRightString(w - 20, 9, f"Page {doc.page}")
    canvas.restoreState()


def make_file_table(files, s_body, w_avail, col1=0.48, col2=0.52):
    t = Table(
        [[Paragraph(f"<font face='Courier' size='7'>{f}</font>", s_body),
          Paragraph(d, s_body)] for f, d in files],
        colWidths=[w_avail * col1, w_avail * col2],
    )
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), CODE_BG),
        ("GRID", (0, 0), (-1, -1), 0.3, BORDER_GRAY),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    return t


def build_pdf():
    doc = SimpleDocTemplate(
        OUTPUT_PATH, pagesize=A4,
        topMargin=45, bottomMargin=40, leftMargin=40, rightMargin=40,
    )
    styles = getSampleStyleSheet()
    w_avail = A4[0] - 80

    # Styles
    s_title = ParagraphStyle("CTitle", parent=styles["Title"],
        fontSize=22, leading=28, textColor=PURPLE, spaceAfter=4,
        alignment=TA_CENTER, fontName="Helvetica-Bold")
    s_subtitle = ParagraphStyle("CSubtitle", parent=styles["Normal"],
        fontSize=12, leading=16, textColor=GRAY, spaceAfter=2, alignment=TA_CENTER)
    s_date = ParagraphStyle("CDate", parent=styles["Normal"],
        fontSize=10, leading=14, textColor=GRAY, spaceAfter=20, alignment=TA_CENTER)
    s_section = ParagraphStyle("CSection", parent=styles["Heading1"],
        fontSize=15, leading=20, textColor=DARK_PURPLE, spaceBefore=18,
        spaceAfter=8, fontName="Helvetica-Bold")
    s_subsection = ParagraphStyle("CSubsection", parent=styles["Heading2"],
        fontSize=12, leading=16, textColor=PURPLE, spaceBefore=12,
        spaceAfter=6, fontName="Helvetica-Bold")
    s_body = ParagraphStyle("CBody", parent=styles["Normal"],
        fontSize=9.5, leading=14, textColor=TEXT_DARK, spaceAfter=6, alignment=TA_JUSTIFY)
    s_bullet = ParagraphStyle("CBullet", parent=s_body,
        leftIndent=16, bulletIndent=6, spaceBefore=2, spaceAfter=2)
    s_file_header = ParagraphStyle("CFileHeader", parent=styles["Normal"],
        fontSize=9, leading=13, textColor=DARK_PURPLE, spaceBefore=8,
        spaceAfter=4, fontName="Helvetica-Bold")

    story = []

    # ── COVER ──
    story.append(Spacer(1, 30))
    story.append(Paragraph("Rapport Complet des Modifications", s_title))
    story.append(Paragraph("Sprint Mercredi 19 - Vendredi 21 Mars 2026", s_subtitle))
    story.append(Paragraph("MindState AI Platform", s_date))
    story.append(HRFlowable(width="60%", thickness=1.5, color=PURPLE,
                            spaceAfter=12, spaceBefore=4, hAlign="CENTER"))
    story.append(Spacer(1, 10))

    # Summary box
    summary = (
        "Ce rapport documente l'ensemble des modifications apportees a la plateforme MindState AI "
        "du mercredi 19 au vendredi 21 mars 2026. <b>6 fonctionnalites majeures</b> ont ete "
        "implementees : enforcement du quota LLM, gestion des limites admin, mode clair par defaut, "
        "rendu professionnel des graphiques, correction de l'alignement des puces, ajout de la fonction "
        "utilisateur avec injection dans le chatbot et la signature email."
    )
    summary_table = Table(
        [[Paragraph(summary, ParagraphStyle("SumBody", parent=s_body,
            textColor=DARK_PURPLE, fontSize=9, leading=13))]],
        colWidths=[w_avail - 16])
    summary_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), LIGHT_PURPLE),
        ("BOX", (0, 0), (-1, -1), 0.5, PURPLE),
        ("TOPPADDING", (0, 0), (-1, -1), 10),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
        ("LEFTPADDING", (0, 0), (-1, -1), 12),
        ("RIGHTPADDING", (0, 0), (-1, -1), 12),
    ]))
    story.append(summary_table)
    story.append(Spacer(1, 12))

    # ── Overview Table ──
    story.append(Paragraph("Vue d'ensemble", s_subsection))
    overview_data = [
        [Paragraph("<b>N.</b>", ParagraphStyle("OH", parent=s_body, textColor=white, fontSize=9)),
         Paragraph("<b>Fonctionnalite</b>", ParagraphStyle("OH2", parent=s_body, textColor=white, fontSize=9)),
         Paragraph("<b>Statut</b>", ParagraphStyle("OH3", parent=s_body, textColor=white, fontSize=9)),
         Paragraph("<b>Commit</b>", ParagraphStyle("OH4", parent=s_body, textColor=white, fontSize=9))],
        [Paragraph("1", s_body), Paragraph("Enforcement quota LLM (HTTP 429)", s_body),
         Paragraph("<font color='#059669'><b>Pousse</b></font>", s_body),
         Paragraph("<font face='Courier' size='7'>1cc00e10</font>", s_body)],
        [Paragraph("2", s_body), Paragraph("Gestion costs_limit depuis /admin", s_body),
         Paragraph("<font color='#059669'><b>Pousse</b></font>", s_body),
         Paragraph("<font face='Courier' size='7'>1cc00e10</font>", s_body)],
        [Paragraph("3", s_body), Paragraph("Mode clair par defaut (light mode)", s_body),
         Paragraph("<font color='#059669'><b>Pousse</b></font>", s_body),
         Paragraph("<font face='Courier' size='7'>04c148e3</font>", s_body)],
        [Paragraph("4", s_body), Paragraph("Graphiques professionnels (AreaChart, tooltips, gradients)", s_body),
         Paragraph("<font color='#059669'><b>Pousse</b></font>", s_body),
         Paragraph("<font face='Courier' size='7'>pushed</font>", s_body)],
        [Paragraph("5", s_body), Paragraph("Correction alignement des puces (bullet points)", s_body),
         Paragraph("<font color='#059669'><b>Pousse</b></font>", s_body),
         Paragraph("<font face='Courier' size='7'>pushed</font>", s_body)],
        [Paragraph("6", s_body), Paragraph("Fonction utilisateur + contexte chat + signature email", s_body),
         Paragraph("<font color='#D97706'><b>Build OK</b></font>", s_body),
         Paragraph("<font face='Courier' size='7'>a commit</font>", s_body)],
    ]
    ov_table = Table(overview_data, colWidths=[28, w_avail * 0.52, w_avail * 0.18, w_avail * 0.20])
    ov_style = [
        ("BACKGROUND", (0, 0), (-1, 0), PURPLE),
        ("GRID", (0, 0), (-1, -1), 0.3, BORDER_GRAY),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]
    for i in range(1, len(overview_data)):
        if i % 2 == 0:
            ov_style.append(("BACKGROUND", (0, i), (-1, i), LIGHT_GRAY))
    ov_table.setStyle(TableStyle(ov_style))
    story.append(ov_table)

    # ════════════════════════════════════════════════════════════
    # SECTION 1 - QUOTA
    # ════════════════════════════════════════════════════════════
    story.append(PageBreak())
    story.append(Paragraph("1. Enforcement du quota LLM", s_section))
    story.append(HRFlowable(width="100%", thickness=0.5, color=BORDER_GRAY, spaceAfter=8))

    story.append(Paragraph("Objectif", s_subsection))
    story.append(Paragraph(
        "Bloquer l'envoi de messages quand un utilisateur atteint 100% de son quota mensuel LLM. "
        "Approche en 2 couches : <b>backend</b> (HTTP 429) + <b>frontend</b> (bouton desactive).", s_body))

    story.append(Paragraph("Implementation backend", s_subsection))
    bullets = [
        "Fonction <font face='Courier' size='8'>_check_quota(db, user_id)</font> ajoutee dans <font face='Courier' size='8'>chat.py</font>",
        "Calcul : <font face='Courier' size='8'>SUM(cost_usd)</font> depuis la table <font face='Courier' size='8'>llm_usage</font> pour le mois en cours",
        "Compare au <font face='Courier' size='8'>costs_limit</font> de l'utilisateur (defaut: 5.0 USD)",
        "Retourne <b>HTTP 429</b> avec message en francais si quota depasse",
        "Appelee dans <font face='Courier' size='8'>start_chat()</font> et <font face='Courier' size='8'>continue_chat()</font>",
    ]
    for b in bullets:
        story.append(Paragraph(b, s_bullet, bulletText="\u2022"))

    story.append(Paragraph("Implementation frontend", s_subsection))
    bullets_fe = [
        "State <font face='Courier' size='8'>quotaExceeded</font> dans ChatInterface.tsx",
        "Callback <font face='Courier' size='8'>onQuotaChange</font> remonte le pourcentage depuis QuotaIndicator",
        "Bouton Send desactive visuellement (classe <font face='Courier' size='8'>quota-blocked</font>: opacity 0.4, cursor not-allowed)",
        "Detection du status 429 dans le catch de <font face='Courier' size='8'>handleSend()</font>",
    ]
    for b in bullets_fe:
        story.append(Paragraph(b, s_bullet, bulletText="\u2022"))

    story.append(Paragraph("Fichiers modifies", s_file_header))
    story.append(make_file_table([
        ["chat.py", "Ajout _check_quota() + appel dans start_chat/continue_chat"],
        ["ChatInterface.tsx", "State quotaExceeded + blocage envoi + classe CSS"],
        ["QuotaIndicator.tsx", "Prop onQuotaChange callback"],
        ["QuotaIndicator.css", "Style .send-btn-new.quota-blocked"],
        ["agents.ts", "Extraction detail depuis reponse 429 streaming"],
    ], s_body, w_avail))

    # ════════════════════════════════════════════════════════════
    # SECTION 2 - ADMIN COSTS_LIMIT
    # ════════════════════════════════════════════════════════════
    story.append(Spacer(1, 8))
    story.append(Paragraph("2. Gestion de la limite depuis /admin", s_section))
    story.append(HRFlowable(width="100%", thickness=0.5, color=BORDER_GRAY, spaceAfter=8))

    story.append(Paragraph(
        "Permettre a l'administrateur de modifier le <font face='Courier' size='8'>costs_limit</font> "
        "par utilisateur depuis l'interface <font face='Courier' size='8'>/admin</font>.", s_body))

    bullets_admin = [
        "Champ <font face='Courier' size='8'>costs_limit: float | None</font> ajoute au schema <font face='Courier' size='8'>AdminUpdateUser</font>",
        "Serialisation dans <font face='Courier' size='8'>serialize_user()</font> : retourne costs_limit et costs",
        "Input numerique \"Limite mensuelle (USD)\" dans le modal d'edition admin (step=0.5, min=0)",
        "Le cycle complet fonctionne : admin augmente la limite -> l'utilisateur peut re-envoyer",
    ]
    for b in bullets_admin:
        story.append(Paragraph(b, s_bullet, bulletText="\u2022"))

    story.append(Paragraph("Fichiers modifies", s_file_header))
    story.append(make_file_table([
        ["schema/users.py", "Ajout costs_limit au schema"],
        ["routes/users.py", "Serialisation + update dans update_user()"],
        ["types.ts", "Ajout costs_limit/costs a l'interface User"],
        ["api/users.ts", "Ajout costs_limit au payload"],
        ["AdminDashboard.tsx", "Champ editable dans le modal"],
    ], s_body, w_avail))

    # ════════════════════════════════════════════════════════════
    # SECTION 3 - LIGHT MODE
    # ════════════════════════════════════════════════════════════
    story.append(Spacer(1, 8))
    story.append(Paragraph("3. Mode clair par defaut", s_section))
    story.append(HRFlowable(width="100%", thickness=0.5, color=BORDER_GRAY, spaceAfter=8))

    story.append(Paragraph(
        "Les nouveaux utilisateurs voyaient le mode sombre si leur OS etait en dark mode. "
        "Desormais, le mode <b>clair (light)</b> est le defaut pour tous.", s_body))

    bullets_light = [
        "Suppression de la detection OS via <font face='Courier' size='8'>window.matchMedia('prefers-color-scheme: dark')</font>",
        "Suppression du listener de changement de preference OS",
        "Le hook <font face='Courier' size='8'>useTheme.ts</font> retourne toujours \"light\" par defaut",
        "Les utilisateurs existants gardent leur preference (localStorage)",
    ]
    for b in bullets_light:
        story.append(Paragraph(b, s_bullet, bulletText="\u2022"))

    story.append(Paragraph("Fichier modifie", s_file_header))
    story.append(make_file_table([
        ["ui/src/hooks/useTheme.ts", "Suppression matchMedia + defaut 'light'"],
    ], s_body, w_avail))

    # ════════════════════════════════════════════════════════════
    # SECTION 4 - CHARTS
    # ════════════════════════════════════════════════════════════
    story.append(PageBreak())
    story.append(Paragraph("4. Graphiques professionnels", s_section))
    story.append(HRFlowable(width="100%", thickness=0.5, color=BORDER_GRAY, spaceAfter=8))

    story.append(Paragraph(
        "Upgrade complet du rendu des graphiques dans le chat, passant d'un affichage basique "
        "a un niveau professionnel avec gradients, tooltips personnalises et formatage numerique.", s_body))

    story.append(Paragraph("Ameliorations", s_subsection))
    bullets_chart = [
        "<b>AreaChart</b> avec remplissage en degrade (gradients SVG) au lieu de LineChart basique",
        "<b>CustomTooltip</b> et <b>PieTooltip</b> : composants React avec glassmorphism (backdrop-filter, border-radius)",
        "<b>formatNumber()</b> : helper de formatage (1500 -> 1.5K, 2000000 -> 2M)",
        "<b>renderPieLabel</b> : labels personnalises sur les PieChart",
        "Palette de couleurs professionnelle : <font face='Courier' size='7'>['#E73C7E', '#C471ED', '#A855F7', '#8B5CF6', '#7C3AED', '#6366F1']</font>",
        "Support dark mode pour les axes, grilles et tooltips",
    ]
    for b in bullets_chart:
        story.append(Paragraph(b, s_bullet, bulletText="\u2022"))

    story.append(Paragraph("Fichiers modifies", s_file_header))
    story.append(make_file_table([
        ["ChatInterface.tsx", "Remplacement ChartRenderer par AreaChart pro + tooltips"],
        ["ChatInterface.css", "Styles .chart-tooltip-pro, .chart-container-modern"],
        ["dark-mode-overrides.css", "Dark mode pour axes, grilles, tooltips"],
    ], s_body, w_avail))

    # ════════════════════════════════════════════════════════════
    # SECTION 5 - BULLETS
    # ════════════════════════════════════════════════════════════
    story.append(Spacer(1, 8))
    story.append(Paragraph("5. Correction alignement des puces", s_section))
    story.append(HRFlowable(width="100%", thickness=0.5, color=BORDER_GRAY, spaceAfter=8))

    story.append(Paragraph(
        "Les puces dans les reponses du chatbot etaient visuellement collees au debut du texte. "
        "Le probleme venait de deux sources : le <b>ReactMarkdown principal</b> n'avait pas de composants "
        "personnalises pour les listes, et le CSS utilisait des pseudo-elements mal positionnes.", s_body))

    story.append(Paragraph("Corrections", s_subsection))
    bullets_fix = [
        "Ajout de composants personnalises <font face='Courier' size='8'>ul/ol/li/blockquote/h1-h3/hr/strong</font> "
        "au ReactMarkdown <b>principal</b> (ligne ~4242)",
        "CSS : <font face='Courier' size='8'>content: \"\u2022\"</font> avec <font face='Courier' size='8'>position: absolute</font> "
        "et <font face='Courier' size='8'>padding-left: 1.5em</font>",
        "Puces violettes (<font face='Courier' size='8'>#7C3AED</font>) premier niveau, "
        "cercles clairs (<font face='Courier' size='8'>#a78bfa</font>) deuxieme niveau",
        "Suppression du <font face='Courier' size='8'>list-style-type</font> natif pour eviter les doubles puces",
    ]
    for b in bullets_fix:
        story.append(Paragraph(b, s_bullet, bulletText="\u2022"))

    story.append(Paragraph("Fichiers modifies", s_file_header))
    story.append(make_file_table([
        ["ChatInterface.tsx", "Composants personnalises dans le ReactMarkdown principal"],
        ["ChatInterface.css", "CSS .ul-modern, .list-item-modern, ::before"],
    ], s_body, w_avail))

    # ════════════════════════════════════════════════════════════
    # SECTION 6 - JOB TITLE
    # ════════════════════════════════════════════════════════════
    story.append(Spacer(1, 8))
    story.append(Paragraph("6. Fonction utilisateur + contexte chat + signature email", s_section))
    story.append(HRFlowable(width="100%", thickness=0.5, color=BORDER_GRAY, spaceAfter=8))

    story.append(Paragraph("6a. Champ job_title dans le profil", s_subsection))
    bullets_jt = [
        "Ajout du champ <b>job_title</b> au modele <font face='Courier' size='8'>UserModel</font> (colonne nullable)",
        "Migration Alembic creee + colonne ajoutee directement en DB dev",
        "Champ editable dans <font face='Courier' size='8'>/profile</font> avec traductions 4 langues (FR, EN, ES, DE)",
        "Modifiable via <font face='Courier' size='8'>update_own_profile()</font> (self) et <font face='Courier' size='8'>update_user()</font> (admin)",
    ]
    for b in bullets_jt:
        story.append(Paragraph(b, s_bullet, bulletText="\u2022"))

    story.append(Paragraph("6b. Contexte utilisateur dans le chatbot", s_subsection))
    bullets_ctx = [
        "Section <b>\"Current User Context\"</b> injectee dans le system prompt du LLM",
        "Contient : nom complet, fonction/titre, email",
        "Le <font face='Courier' size='8'>sender_info</font> est resolu AVANT la creation de l'agent",
        "Permet au chatbot de personnaliser ses reponses et signer correctement les emails",
    ]
    for b in bullets_ctx:
        story.append(Paragraph(b, s_bullet, bulletText="\u2022"))

    story.append(Paragraph("6c. Signature email professionnelle", s_subsection))
    bullets_sig = [
        "Remplacement des emojis Unicode par des labels textuels : Email:, Web:, Adresse:, Tel:",
        "Utilisation de <b>job_title</b> (ex: \"CEO\") au lieu de <b>role</b> systeme (\"admin\") dans la signature",
    ]
    for b in bullets_sig:
        story.append(Paragraph(b, s_bullet, bulletText="\u2022"))

    # Avant/Apres
    story.append(Paragraph("Avant / Apres - Signature email", s_file_header))
    compare_data = [
        [Paragraph("<b>Avant</b>", ParagraphStyle("CH", parent=s_body, textColor=white, fontSize=9)),
         Paragraph("<b>Apres</b>", ParagraphStyle("CH2", parent=s_body, textColor=white, fontSize=9))],
        [Paragraph("<font face='Courier' size='7.5'>Emojis Unicode (envlp, lien, pin, tel)</font>", s_body),
         Paragraph("<font face='Courier' size='7.5'>Email: / Web: / Adresse: / Tel:</font>", s_body)],
        [Paragraph("<font face='Courier' size='7.5'>Role systeme: Admin</font>", s_body),
         Paragraph("<font face='Courier' size='7.5'>Fonction: CEO</font>", s_body)],
    ]
    compare_table = Table(compare_data, colWidths=[w_avail * 0.5, w_avail * 0.5])
    compare_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), PURPLE),
        ("BACKGROUND", (0, 1), (0, -1), RED_BG),
        ("BACKGROUND", (1, 1), (1, -1), GREEN_BG),
        ("GRID", (0, 0), (-1, -1), 0.3, BORDER_GRAY),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]))
    story.append(compare_table)

    story.append(Paragraph("Fichiers modifies (section 6)", s_file_header))
    story.append(make_file_table([
        ["db/models.py", "Ajout colonne job_title"],
        ["schema/users.py", "job_title dans AdminUpdateUser + UserOut"],
        ["routes/users.py", "Serialisation + update 2 endpoints"],
        ["chat.py", "job_title dans sender_info + passage a l'agent"],
        ["chat_service_v2.py", "Parametre sender_info dans create_agent_instance()"],
        ["agent.py", "Parametre sender_info dans create_generic_agent()"],
        ["prompt.py", "Section 'Current User Context' dans le prompt"],
        ["graph_mail_service.py", "job_title remplace role dans la signature"],
        ["email_signature.html", "Labels textuels professionnels"],
        ["types.ts", "job_title dans interface User"],
        ["api/users.ts", "job_title dans le payload"],
        ["ProfilePage.tsx", "Champ Fonction/Titre avec i18n 4 langues"],
        ["migration alembic", "ALTER TABLE users ADD job_title"],
    ], s_body, w_avail, 0.40, 0.60))

    # ════════════════════════════════════════════════════════════
    # ARCHITECTURE PAGE
    # ════════════════════════════════════════════════════════════
    story.append(PageBreak())
    story.append(Paragraph("Architecture - Flux du contexte utilisateur", s_section))
    story.append(HRFlowable(width="100%", thickness=0.5, color=BORDER_GRAY, spaceAfter=8))

    steps = [
        ("1", "Profil", "L'utilisateur saisit sa fonction dans /profile -> sauvegarde en DB via PUT /users/{id}/profile"),
        ("2", "Contexte", "_resolve_sender_context() charge job_title, nom, email depuis la table users"),
        ("3", "Prompt", "sender_info injecte dans build_system_prompt() -> section 'Current User Context'"),
        ("4", "Chat", "Le LLM connait l'identite de l'utilisateur, personnalise ses reponses"),
        ("5", "Email", "La signature utilise job_title + labels textuels professionnels"),
    ]
    for num, title, desc in steps:
        step_data = [[
            Paragraph(f"<b><font color='white' size='14'>{num}</font></b>",
                      ParagraphStyle("StepNum", alignment=TA_CENTER, parent=s_body)),
            Paragraph(f"<b>{title}</b><br/><br/>{desc}", s_body),
        ]]
        step_table = Table(step_data, colWidths=[36, w_avail - 52])
        step_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (0, 0), PURPLE),
            ("BACKGROUND", (1, 0), (1, 0), LIGHT_GRAY),
            ("BOX", (0, 0), (-1, -1), 0.5, BORDER_GRAY),
            ("TOPPADDING", (0, 0), (-1, -1), 8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ("LEFTPADDING", (0, 0), (0, 0), 8),
            ("LEFTPADDING", (1, 0), (1, 0), 10),
            ("RIGHTPADDING", (0, 0), (-1, -1), 10),
            ("VALIGN", (0, 0), (0, 0), "MIDDLE"),
            ("VALIGN", (1, 0), (1, 0), "TOP"),
        ]))
        story.append(step_table)
        story.append(Spacer(1, 4))

    # ── Architecture Quota ──
    story.append(Spacer(1, 8))
    story.append(Paragraph("Architecture - Flux du quota LLM", s_section))
    story.append(HRFlowable(width="100%", thickness=0.5, color=BORDER_GRAY, spaceAfter=8))

    steps_q = [
        ("1", "QuotaIndicator", "Affiche le pourcentage utilise, remonte onQuotaChange au parent"),
        ("2", "Frontend", "Si quota >= 100% : bouton Send desactive, message d'erreur"),
        ("3", "Backend", "_check_quota() verifie SUM(cost_usd) vs costs_limit avant chaque message"),
        ("4", "HTTP 429", "Si depasse, retourne 429 avec message en francais"),
        ("5", "Admin", "L'admin peut modifier costs_limit depuis /admin -> deblocage immediat"),
    ]
    for num, title, desc in steps_q:
        step_data = [[
            Paragraph(f"<b><font color='white' size='14'>{num}</font></b>",
                      ParagraphStyle("StepNum2", alignment=TA_CENTER, parent=s_body)),
            Paragraph(f"<b>{title}</b><br/><br/>{desc}", s_body),
        ]]
        step_table = Table(step_data, colWidths=[36, w_avail - 52])
        step_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (0, 0), ACCENT),
            ("BACKGROUND", (1, 0), (1, 0), LIGHT_GRAY),
            ("BOX", (0, 0), (-1, -1), 0.5, BORDER_GRAY),
            ("TOPPADDING", (0, 0), (-1, -1), 8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ("LEFTPADDING", (0, 0), (0, 0), 8),
            ("LEFTPADDING", (1, 0), (1, 0), 10),
            ("RIGHTPADDING", (0, 0), (-1, -1), 10),
            ("VALIGN", (0, 0), (0, 0), "MIDDLE"),
            ("VALIGN", (1, 0), (1, 0), "TOP"),
        ]))
        story.append(step_table)
        story.append(Spacer(1, 4))

    # ── RECAP FINAL ──
    story.append(PageBreak())
    story.append(Paragraph("Recapitulatif general", s_section))
    story.append(HRFlowable(width="100%", thickness=0.5, color=BORDER_GRAY, spaceAfter=8))

    # Stats
    stats_data = [
        [Paragraph("<b>Metrique</b>", ParagraphStyle("SH", parent=s_body, textColor=white)),
         Paragraph("<b>Valeur</b>", ParagraphStyle("SH2", parent=s_body, textColor=white))],
        [Paragraph("Fonctionnalites implementees", s_body), Paragraph("<b>6</b>", s_body)],
        [Paragraph("Fichiers backend modifies", s_body), Paragraph("<b>12+</b>", s_body)],
        [Paragraph("Fichiers frontend modifies", s_body), Paragraph("<b>10+</b>", s_body)],
        [Paragraph("Migrations DB", s_body), Paragraph("<b>1</b> (job_title)", s_body)],
        [Paragraph("Langues supportees (i18n)", s_body), Paragraph("<b>4</b> (FR, EN, ES, DE)", s_body)],
        [Paragraph("Commits pousses", s_body), Paragraph("<b>4+</b>", s_body)],
        [Paragraph("Commande de build", s_body),
         Paragraph("<font face='Courier' size='7'>docker compose -f infra/dev/docker-compose.yml up -d --build ui ai</font>", s_body)],
    ]
    stats_table = Table(stats_data, colWidths=[w_avail * 0.45, w_avail * 0.55])
    stats_style = [
        ("BACKGROUND", (0, 0), (-1, 0), PURPLE),
        ("GRID", (0, 0), (-1, -1), 0.3, BORDER_GRAY),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]
    for i in range(1, len(stats_data)):
        if i % 2 == 0:
            stats_style.append(("BACKGROUND", (0, i), (-1, i), LIGHT_GRAY))
    stats_table.setStyle(TableStyle(stats_style))
    story.append(stats_table)

    story.append(Spacer(1, 16))

    # Technologies
    story.append(Paragraph("Technologies utilisees", s_subsection))
    tech_bullets = [
        "<b>Backend</b> : Python, FastAPI, SQLAlchemy, Alembic, LangChain, PostgreSQL",
        "<b>Frontend</b> : React, TypeScript, Recharts, ReactMarkdown, CSS3",
        "<b>Infrastructure</b> : Docker Compose, Nginx, MinIO, Keycloak",
        "<b>APIs externes</b> : Microsoft Graph (email), OpenAI, Anthropic, Google AI",
        "<b>Outils</b> : Git, Docker, Alembic migrations",
    ]
    for b in tech_bullets:
        story.append(Paragraph(b, s_bullet, bulletText="\u2022"))

    # Build
    doc.build(story, onFirstPage=header_footer, onLaterPages=header_footer)
    print(f"PDF generated: {OUTPUT_PATH}")


if __name__ == "__main__":
    build_pdf()
