# -*- coding: utf-8 -*-
"""
Rapport COMPLET des modifications - MindState AI / intelligo!
Du Vendredi 20 Mars au Samedi 21 Mars 2026 (23h30)
24 commits - 69 fichiers - 12 420 lignes ajoutées
"""

import os
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.colors import HexColor, white
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
    PageBreak, HRFlowable, KeepTogether,
)
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

# ── FONTS ──
FONT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonts")
pdfmetrics.registerFont(TTFont("Syne-Bold", os.path.join(FONT_DIR, "Syne-Bold.ttf")))
pdfmetrics.registerFont(TTFont("Syne-ExtraBold", os.path.join(FONT_DIR, "Syne-ExtraBold.ttf")))
pdfmetrics.registerFont(TTFont("DMSans", os.path.join(FONT_DIR, "DMSans-Regular.ttf")))
pdfmetrics.registerFont(TTFont("DMSans-Light", os.path.join(FONT_DIR, "DMSans-Light.ttf")))
pdfmetrics.registerFont(TTFont("DMSans-Medium", os.path.join(FONT_DIR, "DMSans-Medium.ttf")))

# ── COULEURS ──
PURPLE      = HexColor("#7A1ECB")
DARK_PURPLE = HexColor("#5B16A0")
LIGHT_PURPLE= HexColor("#F3E8FF")
VERY_LIGHT  = HexColor("#FAF5FF")
PINK        = HexColor("#E73C7E")
GRAY        = HexColor("#6B7280")
LGRAY       = HexColor("#F9FAFB")
MGRAY       = HexColor("#E5E7EB")
DGRAY       = HexColor("#374151")
TXT         = HexColor("#1F2937")
CODE_BG     = HexColor("#F3F4F6")
GREEN       = HexColor("#059669")
GREEN_BG    = HexColor("#ECFDF5")
GREEN_D     = HexColor("#065F46")
RED_BG      = HexColor("#FEF2F2")
ORANGE      = HexColor("#D97706")
BLUE        = HexColor("#2563EB")
BLUE_BG     = HexColor("#EFF6FF")

OUT = r"C:\Users\HassenGARA\PycharmProjects\app\rapport_modifications_complet.pdf"
W, H = A4
M = 40
AV = W - 2*M


def hf(canvas, doc):
    canvas.saveState()
    canvas.setFillColor(PURPLE); canvas.rect(0, H-30, W, 30, fill=1, stroke=0)
    canvas.setFillColor(PINK);   canvas.rect(0, H-33, W, 3, fill=1, stroke=0)
    canvas.setFillColor(white)
    canvas.setFont("Syne-ExtraBold", 10)
    canvas.drawString(M, H-22, "intelligo!")
    iw = pdfmetrics.stringWidth("intelligo!", "Syne-ExtraBold", 10)
    canvas.setFont("DMSans-Light", 8)
    canvas.drawString(M + iw + 4, H-21, "by MindState AI")
    canvas.setFont("DMSans", 8)
    canvas.drawRightString(W-M, H-21, "Rapport de Modifications \u2014 20-21 Mars 2026")
    canvas.setFillColor(LGRAY); canvas.rect(0, 0, W, 26, fill=1, stroke=0)
    canvas.setStrokeColor(MGRAY); canvas.line(M, 26, W-M, 26)
    canvas.setFillColor(GRAY); canvas.setFont("DMSans", 7)
    canvas.drawString(M, 10, "MindState AI \u2014 Document confidentiel")
    canvas.drawRightString(W-M, 10, f"Page {doc.page}")
    canvas.restoreState()


def S():
    b = getSampleStyleSheet()
    return {
        "T":  PS("T",  b["Title"], 28, 34, PURPLE,  6, TA_CENTER, "Syne-ExtraBold"),
        "ST": PS("ST", b["Normal"],14, 20, DGRAY,   4, TA_CENTER, "DMSans-Light"),
        "DT": PS("DT", b["Normal"],11, 15, GRAY,   20, TA_CENTER, "DMSans"),
        "AU": PS("AU", b["Normal"],11, 15, DARK_PURPLE, 6, TA_CENTER, "DMSans-Medium"),
        "S1": PS("S1", b["Heading1"],16, 22, DARK_PURPLE, 8, sb=16, fn="Syne-Bold"),
        "S2": PS("S2", b["Heading2"],12, 16, PURPLE, 6, sb=12, fn="Syne-Bold"),
        "S3": PS("S3", b["Heading3"],10.5, 14, DARK_PURPLE, 4, sb=8, fn="Syne-Bold"),
        "B":  PS("B",  b["Normal"], 9.5, 14, TXT, 5, al=TA_JUSTIFY, fn="DMSans"),
        "BL": PS("BL", b["Normal"], 9.5, 14, TXT, 3, li=18, bi=6, fn="DMSans"),
        "BL2":PS("BL2",b["Normal"], 9, 13, TXT, 2, li=34, bi=22, fn="DMSans"),
        "FH": PS("FH", b["Normal"], 9, 13, DARK_PURPLE, 4, sb=8, fn="Syne-Bold"),
        "TH": PS("TH", b["Normal"], 8.5, 12, white, fn="DMSans-Medium"),
        "TC": PS("TC", b["Normal"], 8.5, 12, TXT, fn="DMSans"),
        "CD": PS("CD", b["Normal"], 7.5, 10, HexColor("#1E293B"), fn="Courier"),
        "N":  PS("N",  b["Normal"], 9, 13, DARK_PURPLE, li=10, sb=4, sa=4, fn="DMSans"),
    }


def PS(name, parent, fs, ld, tc, sa=0, al=None, fn=None, sb=0, li=0, bi=0):
    kw = {"parent": parent, "fontSize": fs, "leading": ld, "textColor": tc, "spaceAfter": sa}
    if al: kw["alignment"] = al
    if fn: kw["fontName"] = fn
    if sb: kw["spaceBefore"] = sb
    if li: kw["leftIndent"] = li
    if bi: kw["bulletIndent"] = bi
    return ParagraphStyle(name, **kw)


def c(t): return f'<font face="Courier" size="8">{t}</font>'
def b(t): return f'<b>{t}</b>'
def g(t): return f'<font color="#059669"><b>{t}</b></font>'
def o(t): return f'<font color="#D97706"><b>{t}</b></font>'

def hr(): return HRFlowable(width="100%", thickness=0.5, color=MGRAY, spaceAfter=6)

def box(text, s, bg=LIGHT_PURPLE, bd=PURPLE):
    t = Table([[Paragraph(text, s)]], colWidths=[AV-8])
    t.setStyle(TableStyle([
        ("BACKGROUND",(0,0),(-1,-1),bg), ("BOX",(0,0),(-1,-1),0.6,bd),
        ("TOPPADDING",(0,0),(-1,-1),10), ("BOTTOMPADDING",(0,0),(-1,-1),10),
        ("LEFTPADDING",(0,0),(-1,-1),12), ("RIGHTPADDING",(0,0),(-1,-1),12),
    ]))
    return t

def ftable(rows, s, c1=0.40, c2=0.60):
    data = [[Paragraph(f'<font face="Courier" size="7">{f}</font>', s["TC"]),
             Paragraph(d, s["TC"])] for f,d in rows]
    t = Table(data, colWidths=[AV*c1, AV*c2])
    st = [("GRID",(0,0),(-1,-1),0.3,MGRAY),
          ("TOPPADDING",(0,0),(-1,-1),4), ("BOTTOMPADDING",(0,0),(-1,-1),4),
          ("LEFTPADDING",(0,0),(-1,-1),6), ("VALIGN",(0,0),(-1,-1),"TOP")]
    for i in range(len(rows)):
        st.append(("BACKGROUND",(0,i),(-1,i), LGRAY if i%2==0 else white))
    t.setStyle(TableStyle(st)); return t

def steps(items, accent=PURPLE):
    els = []
    for num, title, desc in items:
        row = [[Paragraph(f'<font color="white" size="13"><b>{num}</b></font>',
                PS("SN","",13,18,white,al=TA_CENTER,fn="Syne-Bold")),
                Paragraph(f'<b>{title}</b><br/><font size="8.5">{desc}</font>',
                PS("SD","",9,13,TXT,fn="DMSans"))]]
        t = Table(row, colWidths=[32, AV-48])
        t.setStyle(TableStyle([
            ("BACKGROUND",(0,0),(0,0),accent), ("BACKGROUND",(1,0),(1,0),LGRAY),
            ("BOX",(0,0),(-1,-1),0.4,MGRAY),
            ("TOPPADDING",(0,0),(-1,-1),8), ("BOTTOMPADDING",(0,0),(-1,-1),8),
            ("LEFTPADDING",(0,0),(0,0),8), ("LEFTPADDING",(1,0),(1,0),10),
            ("RIGHTPADDING",(0,0),(-1,-1),10), ("VALIGN",(0,0),(-1,-1),"MIDDLE"),
        ]))
        els.append(t); els.append(Spacer(1,3))
    return els


def build():
    doc = SimpleDocTemplate(OUT, pagesize=A4, topMargin=46, bottomMargin=38, leftMargin=M, rightMargin=M)
    s = S()
    # need base style for boxes
    sb = getSampleStyleSheet()
    bx = ParagraphStyle("BX", parent=sb["Normal"], fontSize=9.5, leading=14, textColor=DARK_PURPLE, fontName="DMSans")
    st = []

    # ═══════════════════ COUVERTURE ═══════════════════
    st.append(Spacer(1,55))
    st.append(Paragraph("Rapport Complet des Modifications", s["T"]))
    st.append(Spacer(1,6))
    st.append(Paragraph(
        '<font face="Syne-ExtraBold" size="16">intelligo!</font>'
        '&nbsp;&nbsp;<font face="DMSans-Light" size="12">by MindState AI</font>', s["ST"]))
    st.append(Paragraph("Du Vendredi 20 Mars au Samedi 21 Mars 2026 (23h30)", s["DT"]))
    st.append(Paragraph("Rapport effectu\u00e9 par <b>Hassen GARA</b> \u2014 CEO MindState AI", s["AU"]))
    st.append(HRFlowable(width="50%", thickness=2, color=PURPLE, spaceAfter=16, spaceBefore=6, hAlign="CENTER"))

    st.append(box(
        "Ce document d\u00e9taille l\u2019ensemble des modifications apport\u00e9es \u00e0 la plateforme "
        "<b>intelligo! by MindState AI</b> sur la p\u00e9riode du 20 au 21 mars 2026. "
        "<b>24 commits</b> ont \u00e9t\u00e9 pouss\u00e9s, couvrant <b>69 fichiers</b> "
        "pour un total de <b>12 420 lignes ajout\u00e9es</b> et <b>3 173 lignes supprim\u00e9es</b>. "
        "Les fonctionnalit\u00e9s couvrent le dark mode complet, le syst\u00e8me multi-agents, "
        "l\u2019assistant vocal, le quota LLM, l\u2019export PDF, le branding, et bien plus.", bx))
    st.append(Spacer(1,14))

    # ── STATS ──
    st.append(Paragraph("Chiffres cl\u00e9s", s["S2"]))
    kpi = [
        [Paragraph("<b>M\u00e9trique</b>", s["TH"]), Paragraph("<b>Valeur</b>", s["TH"])],
        [Paragraph("Commits pouss\u00e9s", s["TC"]), Paragraph("<b>24</b>", s["TC"])],
        [Paragraph("Fichiers cr\u00e9\u00e9s", s["TC"]), Paragraph("<b>17</b>", s["TC"])],
        [Paragraph("Fichiers modifi\u00e9s", s["TC"]), Paragraph("<b>52</b>", s["TC"])],
        [Paragraph("Lignes ajout\u00e9es", s["TC"]), Paragraph("<b>+12 420</b>", s["TC"])],
        [Paragraph("Lignes supprim\u00e9es", s["TC"]), Paragraph("<b>\u22123 173</b>", s["TC"])],
        [Paragraph("Solde net", s["TC"]), Paragraph("<b>+9 247 lignes</b>", s["TC"])],
    ]
    kt = Table(kpi, colWidths=[AV*0.45, AV*0.55])
    kst = [("BACKGROUND",(0,0),(-1,0),PURPLE), ("GRID",(0,0),(-1,-1),0.3,MGRAY),
           ("TOPPADDING",(0,0),(-1,-1),5), ("BOTTOMPADDING",(0,0),(-1,-1),5),
           ("LEFTPADDING",(0,0),(-1,-1),8), ("VALIGN",(0,0),(-1,-1),"MIDDLE")]
    for i in range(1,len(kpi)):
        if i%2==0: kst.append(("BACKGROUND",(0,i),(-1,i),VERY_LIGHT))
    kt.setStyle(TableStyle(kst)); st.append(kt)

    # ── TABLE DES MATI\u00c8RES ──
    st.append(Spacer(1,12))
    st.append(Paragraph("Table des mati\u00e8res", s["S2"]))
    toc = [
        ("1","Dark mode complet sur toute la plateforme (4 commits)"),
        ("2","Branding intelligo! by MindState AI"),
        ("3","Assistant vocal plein \u00e9cran avec orbe anim\u00e9"),
        ("4","Sidebar fusionn\u00e9e avec panneau de conversations"),
        ("5","Exp\u00e9rience de streaming am\u00e9lior\u00e9e (curseur, auto-scroll)"),
        ("6","Refonte de l\u2019export PDF"),
        ("7","Agent Team Builder \u2014 Syst\u00e8me multi-agents visuel"),
        ("8","Dropdown @ mention compact avec onglets Agents/Teams"),
        ("9","Suivi d\u2019activit\u00e9 des agents en temps r\u00e9el"),
        ("10","Suggestion intelligente d\u2019outils (Smart Tool Suggestion)"),
        ("11","Rendu premium des r\u00e9ponses du chatbot"),
        ("12","Indicateur de consommation du quota mensuel"),
        ("13","Enforcement du quota LLM + gestion admin"),
        ("14","Mode clair par d\u00e9faut pour les nouveaux utilisateurs"),
        ("15","Graphiques professionnels + correction alignement des puces"),
        ("16","Fonction utilisateur (job_title) + contexte chat + signature email"),
    ]
    td = []
    for n,t in toc:
        td.append([Paragraph(f'<font color="#7A1ECB"><b>{n}</b></font>', s["TC"]),
                    Paragraph(t, s["TC"])])
    tt = Table(td, colWidths=[28, AV-44])
    tt.setStyle(TableStyle([("TOPPADDING",(0,0),(-1,-1),3), ("BOTTOMPADDING",(0,0),(-1,-1),3),
                            ("LEFTPADDING",(0,0),(-1,-1),6), ("LINEBELOW",(0,0),(-1,-1),0.2,MGRAY)]))
    st.append(tt)

    # ═══════════════════ SECTION 1 \u2014 DARK MODE ═══════════════════
    st.append(PageBreak())
    st.append(Paragraph("1. Dark mode complet sur toute la plateforme", s["S1"])); st.append(hr())
    st.append(Paragraph(f"Commits : {c('5843772c')}, {c('4c49a5e2')}, {c('af5b9b6a')}, {c('a34c2a72')}, {c('40260cee')}, {c('a01a7357')}", s["B"]))

    st.append(Paragraph("1.1 Infrastructure", s["S2"]))
    for x in [
        f"Cr\u00e9ation du contexte de th\u00e8me React : {c('ThemeContext.tsx')} et {c('useTheme.ts')}",
        f"Persistance du choix utilisateur dans {c('localStorage')}",
        f"Toggle dark/light mode int\u00e9gr\u00e9 dans la sidebar",
        f"Fichier {c('dark-mode-overrides.css')} : <b>3 681 lignes</b> de surcharges CSS",
        f"Import ajout\u00e9 dans {c('main.tsx')} pour charger les overrides globalement",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    st.append(Paragraph("1.2 Couverture par composant", s["S2"]))
    cov = [
        [Paragraph("<b>Zone</b>", s["TH"]), Paragraph("<b>Composants couverts</b>", s["TH"])],
        [Paragraph("Administration", s["TC"]), Paragraph("AdminDashboard, SuperAdmin, formulaires de gestion", s["TC"])],
        [Paragraph("Agents sp\u00e9cialis\u00e9s", s["TC"]), Paragraph("Recruiter, Bank Agent (16 fichiers CSS surcharg\u00e9s)", s["TC"])],
        [Paragraph("Workspaces", s["TC"]), Paragraph("Cards, dropdowns, modals, headers, d\u00e9tails", s["TC"])],
        [Paragraph("Chat", s["TC"]), Paragraph("Messages, boutons, inputs, code blocks, tooltips", s["TC"])],
        [Paragraph("Liste de conversations", s["TC"]), Paragraph("Suppression des styles inline, fix item actif", s["TC"])],
        [Paragraph("Dashboard", s["TC"]), Paragraph("Ic\u00f4ne avec currentColor + classe CSS pour flexibilit\u00e9", s["TC"])],
        [Paragraph("Export PDF", s["TC"]), Paragraph("Force le mode clair lors de l\u2019export pour coh\u00e9rence", s["TC"])],
    ]
    cvt = Table(cov, colWidths=[AV*0.28, AV*0.72])
    cvt.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,0),PURPLE), ("GRID",(0,0),(-1,-1),0.3,MGRAY),
        ("TOPPADDING",(0,0),(-1,-1),4), ("BOTTOMPADDING",(0,0),(-1,-1),4),
        ("LEFTPADDING",(0,0),(-1,-1),6), ("VALIGN",(0,0),(-1,-1),"TOP"),
        ("BACKGROUND",(0,2),(-1,2),LGRAY), ("BACKGROUND",(0,4),(-1,4),LGRAY),
        ("BACKGROUND",(0,6),(-1,6),LGRAY)]))
    st.append(cvt)

    st.append(Paragraph("1.3 Fichiers cr\u00e9\u00e9s", s["FH"]))
    st.append(ftable([
        ("ui/src/hooks/ThemeContext.tsx", "Contexte React pour le th\u00e8me (Provider + Consumer)"),
        ("ui/src/hooks/useTheme.ts", "Hook useTheme avec localStorage et d\u00e9faut light"),
        ("ui/src/dark-mode-overrides.css", "3 681 lignes de surcharges CSS dark mode"),
    ], s))

    # ═══════════════════ SECTION 2 \u2014 BRANDING ═══════════════════
    st.append(Spacer(1,8))
    st.append(Paragraph("2. Branding intelligo! by MindState AI", s["S1"])); st.append(hr())
    st.append(Paragraph(f"Commit : {c('5911d2f8')}", s["B"]))
    for x in [
        "Remplacement des logos PNG par le texte \u00ab\u2009intelligo!\u2009\u00bb en police <b>Syne</b>",
        "Sous-titre \u00ab\u2009by MindState AI\u2009\u00bb en police <b>DM Sans</b>",
        "Support complet du dark mode pour le branding",
        "Sidebar r\u00e9duite : ic\u00f4ne MindState conserv\u00e9e",
        f"Fichier modifi\u00e9 : {c('Sidebar.tsx')} et {c('Sidebar.css')}",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    # ═══════════════════ SECTION 3 \u2014 VOICE ═══════════════════
    st.append(Spacer(1,8))
    st.append(Paragraph("3. Assistant vocal plein \u00e9cran", s["S1"])); st.append(hr())
    st.append(Paragraph(f"Commit : {c('6a94cd11')}", s["B"]))
    for x in [
        "Remplacement du bouton micro inline par un <b>modal plein \u00e9cran</b>",
        "Orbe violet anim\u00e9 r\u00e9agissant aux \u00e9tats vocaux (listening, speaking, AI responding)",
        "Panneau de transcription en temps r\u00e9el avec historique de conversation",
        "D\u00e9marrage automatique de la session vocale \u00e0 l\u2019ouverture",
        "Interface professionnelle avec layout \u00e9pur\u00e9",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))
    st.append(Paragraph("Fichiers cr\u00e9\u00e9s", s["FH"]))
    st.append(ftable([
        ("VoiceAssistantOverlay.tsx", "Composant React (233 lignes) \u2014 modal, orbe, transcription"),
        ("VoiceAssistantOverlay.css", "Styles CSS (339 lignes) \u2014 animations, layout responsive"),
    ], s))

    # ═══════════════════ SECTION 4 \u2014 SIDEBAR ═══════════════════
    st.append(PageBreak())
    st.append(Paragraph("4. Sidebar fusionn\u00e9e avec panneau de conversations", s["S1"])); st.append(hr())
    st.append(Paragraph(f"Commits : {c('d697bfcb')}, {c('ffa8bad8')}", s["B"]))
    for x in [
        "Fusion des deux sidebars (navigation + conversations) en une seule",
        f"Nouveau composant {c('ConversationPanel.tsx')} pour la liste des conversations",
        f"Contexte d\u00e9di\u00e9 {c('ConversationSidebarContext.tsx')} pour l\u2019\u00e9tat de la sidebar",
        "Splitter redimensionnable entre navigation et liste de conversations",
        "Layout compact : espaces, paddings et avatars r\u00e9duits",
        "Messages d\u2019accueil dynamiques selon l\u2019heure (matin/apr\u00e8s-midi/soir/nuit)",
        "Personnalisation avec le pr\u00e9nom de l\u2019utilisateur (FR/EN/ES/DE)",
        f"Fix : unification du styling nav entre les routes {c('/dashboard')} et {c('/convers')}",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    # ═══════════════════ SECTION 5 \u2014 STREAMING ═══════════════════
    st.append(Spacer(1,8))
    st.append(Paragraph("5. Exp\u00e9rience de streaming am\u00e9lior\u00e9e", s["S1"])); st.append(hr())
    st.append(Paragraph(f"Commit : {c('f2a646c4')}", s["B"]))
    for x in [
        "Curseur inline de type ChatGPT (barre clignotante) pendant le streaming",
        "Auto-scroll intelligent : s\u2019arr\u00eate quand l\u2019utilisateur remonte, reprend en bas",
        "Input qui r\u00e9tr\u00e9cit pendant le streaming pour laisser de la place",
        "Espacement r\u00e9duit entre les messages et taille des avatars diminu\u00e9e",
        "Suppression de l\u2019effet de surr\u00e9l\u00e9vation au hover",
        f"Fichier modifi\u00e9 : {c('ChatInterface.tsx')} et {c('ChatInterface.css')}",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    # ═══════════════════ SECTION 6 \u2014 PDF EXPORT ═══════════════════
    st.append(Spacer(1,8))
    st.append(Paragraph("6. Refonte de l\u2019export PDF", s["S1"])); st.append(hr())
    st.append(Paragraph(f"Commits : {c('813cc976')}, {c('facaedf4')}", s["B"]))
    for x in [
        "Orientation automatique portrait/paysage selon le contenu",
        "Num\u00e9rotation de pages (X / N) sur chaque page",
        "Header \u00ab\u2009intelligo!\u2009\u00bb avec police Syne, date et copyright MindState AI",
        "Suppression du logo MSAI, branding textuel \u00e9pur\u00e9",
        "Sauts de page corrig\u00e9s : messages utilisateur prot\u00e9g\u00e9s, messages assistant d\u00e9coup\u00e9s aux paragraphes",
        "Messages utilisateur en texte brut (sans cadre de fond)",
        "Mode clair forc\u00e9 lors de l\u2019export PDF pour garantir la coh\u00e9rence visuelle",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    # ═══════════════════ SECTION 7 \u2014 MULTI-AGENTS ═══════════════════
    st.append(PageBreak())
    st.append(Paragraph("7. Agent Team Builder \u2014 Syst\u00e8me multi-agents visuel", s["S1"])); st.append(hr())
    st.append(Paragraph(f"Commit : {c('96aa6d3e')}", s["B"]))
    st.append(Paragraph(
        "Fonctionnalit\u00e9 majeure permettant de cr\u00e9er des \u00e9quipes d\u2019agents IA "
        "avec un \u00e9diteur visuel de type workflow (canvas drag & drop). Les agents sont repr\u00e9sent\u00e9s "
        "comme des n\u0153uds connect\u00e9s entre eux pour d\u00e9finir l\u2019ordre d\u2019ex\u00e9cution.", s["B"]))

    st.append(Paragraph("7.1 Mod\u00e8les de donn\u00e9es (backend)", s["S2"]))
    for x in [
        f"Table {c('agent_teams')} : m\u00e9tadonn\u00e9es de l\u2019\u00e9quipe (id, name, description, user_id, workspace_id)",
        f"Table {c('agent_team_members')} : n\u0153uds du workflow (agent_id, position_x, position_y, role, execution_order)",
        f"Table {c('agent_team_connections')} : ar\u00eates du workflow (from_member_id, to_member_id)",
        "Suppression en cascade activ\u00e9e pour le nettoyage automatique des orphelins",
        "Cl\u00e9s \u00e9trang\u00e8res avec index sur user_id, team_id, member_id",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    st.append(Paragraph("7.2 API REST (8 endpoints)", s["S2"]))
    api_data = [
        [Paragraph("<b>M\u00e9thode</b>", s["TH"]), Paragraph("<b>Route</b>", s["TH"]), Paragraph("<b>Description</b>", s["TH"])],
        [Paragraph("POST", s["TC"]), Paragraph(c("/agent-teams/"), s["TC"]), Paragraph("Cr\u00e9er une \u00e9quipe", s["TC"])],
        [Paragraph("GET", s["TC"]), Paragraph(c("/agent-teams/user/{id}"), s["TC"]), Paragraph("Lister les \u00e9quipes d\u2019un utilisateur", s["TC"])],
        [Paragraph("GET", s["TC"]), Paragraph(c("/agent-teams/{id}"), s["TC"]), Paragraph("R\u00e9cup\u00e9rer une \u00e9quipe compl\u00e8te", s["TC"])],
        [Paragraph("PUT", s["TC"]), Paragraph(c("/agent-teams/{id}"), s["TC"]), Paragraph("Mettre \u00e0 jour une \u00e9quipe", s["TC"])],
        [Paragraph("DELETE", s["TC"]), Paragraph(c("/agent-teams/{id}"), s["TC"]), Paragraph("Supprimer une \u00e9quipe", s["TC"])],
        [Paragraph("POST", s["TC"]), Paragraph(c("/agent-teams/{id}/members"), s["TC"]), Paragraph("Ajouter un membre \u00e0 l\u2019\u00e9quipe", s["TC"])],
        [Paragraph("DELETE", s["TC"]), Paragraph(c("/agent-teams/{id}/members/{mid}"), s["TC"]), Paragraph("Retirer un membre", s["TC"])],
        [Paragraph("PUT", s["TC"]), Paragraph(c("/agent-teams/{id}/layout"), s["TC"]), Paragraph("Sauvegarder le layout complet", s["TC"])],
    ]
    at = Table(api_data, colWidths=[AV*0.12, AV*0.42, AV*0.46])
    atst = [("BACKGROUND",(0,0),(-1,0),PURPLE), ("GRID",(0,0),(-1,-1),0.3,MGRAY),
            ("TOPPADDING",(0,0),(-1,-1),4), ("BOTTOMPADDING",(0,0),(-1,-1),4),
            ("LEFTPADDING",(0,0),(-1,-1),6), ("VALIGN",(0,0),(-1,-1),"MIDDLE")]
    for i in range(1,len(api_data)):
        if i%2==0: atst.append(("BACKGROUND",(0,i),(-1,i),LGRAY))
    at.setStyle(TableStyle(atst)); st.append(at)

    st.append(Paragraph("7.3 Interface visuelle (frontend)", s["S2"]))
    for x in [
        f"Composant {c('AgentTeamBuilder.tsx')} bas\u00e9 sur <b>React Flow</b> (drag & drop, connexions)",
        f"Composant {c('AgentNode.tsx')} : n\u0153ud personnalis\u00e9 pour chaque agent dans le canvas",
        f"Fichier CSS d\u00e9di\u00e9 : {c('AgentTeamBuilder.css')} (<b>659 lignes</b>)",
        f"Client API : {c('agentTeams.ts')} pour les op\u00e9rations CRUD",
        f"Constantes partag\u00e9es : {c('staticAgents.ts')}",
        f"Route {c('/agent-teams')} ajout\u00e9e dans {c('App.tsx')} avec navigation sidebar",
        "Les \u00e9quipes apparaissent dans le dropdown @ mention avec ic\u00f4ne FaUsers et badge TEAM",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    st.append(Paragraph("7.4 Fichiers cr\u00e9\u00e9s et modifi\u00e9s", s["FH"]))
    st.append(ftable([
        ("ai/.../routes/teams.py", "API CRUD compl\u00e8te pour les \u00e9quipes d\u2019agents"),
        ("ai/.../schema/teams.py", "Sch\u00e9mas Pydantic pour les op\u00e9rations sur les \u00e9quipes"),
        ("ai/.../db/models.py", "3 nouveaux mod\u00e8les : AgentTeam, AgentTeamMember, AgentTeamConnection"),
        ("ui/.../AgentTeamBuilder.tsx", "\u00c9diteur visuel React Flow avec drag & drop"),
        ("ui/.../AgentNode.tsx", "N\u0153ud personnalis\u00e9 pour le canvas"),
        ("ui/.../AgentTeamBuilder.css", "659 lignes de styles pour l\u2019\u00e9diteur"),
        ("ui/src/api/agentTeams.ts", "Client API pour les \u00e9quipes"),
        ("ui/src/constants/staticAgents.ts", "Constantes d\u2019agents partag\u00e9es"),
        ("ui/src/App.tsx", "Route /agent-teams + navigation sidebar"),
    ], s, 0.38, 0.62))

    # ═══════════════════ SECTION 8 \u2014 @ MENTION ═══════════════════
    st.append(Spacer(1,8))
    st.append(Paragraph("8. Dropdown @ mention compact avec onglets", s["S1"])); st.append(hr())
    st.append(Paragraph(f"Commits : {c('1e4cd498')}, {c('d2cc5dc7')}", s["B"]))
    for x in [
        "Avatars r\u00e9duits, espacement plus serr\u00e9, look professionnel",
        "Ajout de boutons d\u2019onglets \u00ab\u2009Agents\u2009\u00bb et \u00ab\u2009Teams\u2009\u00bb dans le dropdown",
        "Layout am\u00e9lior\u00e9 et styling du dropdown",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    # ═══════════════════ SECTION 9 \u2014 ACTIVITY TRACKING ═══════════════════
    st.append(Spacer(1,8))
    st.append(Paragraph("9. Suivi d\u2019activit\u00e9 des agents en temps r\u00e9el", s["S1"])); st.append(hr())
    st.append(Paragraph(f"Commit : {c('35481a74')}", s["B"]))
    st.append(Paragraph("9.1 Backend", s["S2"]))
    for x in [
        f"Modification de {c('chat_service_v2.py')} pour \u00e9mettre des \u00e9v\u00e9nements NDJSON",
        f"Capture des \u00e9v\u00e9nements LangChain {c('astream_events v2')} (on_tool_start/end, on_retriever_start/end)",
        "Chaque \u00e9v\u00e9nement inclut un label lisible et le suivi de la dur\u00e9e d\u2019ex\u00e9cution",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))
    st.append(Paragraph("9.2 Frontend", s["S2"]))
    for x in [
        f"Parsing des \u00e9v\u00e9nements NDJSON dans {c('ChatInterface.tsx')} avec fallback",
        "Timeline d\u2019activit\u00e9 repliable avec spinner (en cours) ou coche (termin\u00e9)",
        "Affichage de la dur\u00e9e d\u2019ex\u00e9cution et des d\u00e9tails de chaque \u00e9tape",
        "D\u00e9tection automatique pour compatibilit\u00e9 ascendante avec les r\u00e9ponses texte brut",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    # ═══════════════════ SECTION 10 \u2014 SMART TOOL SUGGESTION ═══════════════════
    st.append(PageBreak())
    st.append(Paragraph("10. Suggestion intelligente d\u2019outils", s["S1"])); st.append(hr())
    st.append(Paragraph(f"Commit : {c('f0a50e7d')}", s["B"]))
    for x in [
        "D\u00e9tection backend par regex (FR + EN) quand le message n\u00e9cessite un outil d\u00e9sactiv\u00e9",
        "Outils d\u00e9tect\u00e9s : <b>Web Search</b> et <b>Code Interpreter</b>",
        "Carte de suggestion avec boutons \u00ab\u2009Activer\u2009\u00bb / \u00ab\u2009Continuer sans\u2009\u00bb",
        "Si accept\u00e9 : active l\u2019outil et r\u00e9envoie le message automatiquement",
        "Si refus\u00e9 : continue sans activation",
        f"Param\u00e8tre {c('skip_suggestions')} pour contourner la d\u00e9tection",
        f"108+ lignes de CSS d\u00e9di\u00e9es pour la carte de suggestion",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    # ═══════════════════ SECTION 11 \u2014 PREMIUM UI ═══════════════════
    st.append(Spacer(1,8))
    st.append(Paragraph("11. Rendu premium des r\u00e9ponses du chatbot", s["S1"])); st.append(hr())
    st.append(Paragraph(f"Commit : {c('280e0834')}", s["B"]))
    for x in [
        "Titres personnalis\u00e9s avec soulignement en d\u00e9grad\u00e9 violet",
        "Citations (blockquotes) avec bordure accent \u00e0 gauche",
        "Puces violettes personnalis\u00e9es",
        f"Code inline premium avec police {c('JetBrains Mono')}",
        "Tableaux am\u00e9lior\u00e9s avec lignes altern\u00e9es",
        "S\u00e9parateurs HR en d\u00e9grad\u00e9",
        "Headers de blocs de code avec badges de langage",
        "Support dark mode complet pour tous les \u00e9l\u00e9ments",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    # ═══════════════════ SECTION 12 \u2014 QUOTA INDICATOR ═══════════════════
    st.append(Spacer(1,8))
    st.append(Paragraph("12. Indicateur de consommation du quota mensuel", s["S1"])); st.append(hr())
    st.append(Paragraph(f"Commit : {c('ad73e87c')}", s["B"]))
    for x in [
        "Indicateur circulaire de progression \u00e0 c\u00f4t\u00e9 du bouton d\u2019envoi",
        "Code couleur : vert (< 60%), orange (60-90%), rouge (> 90%)",
        "Popover cliquable avec ventilation d\u00e9taill\u00e9e",
        "Statistiques : consommation de tokens, nombre de requ\u00eates, d\u00e9tail par mod\u00e8le",
        "Rafra\u00eechissement automatique apr\u00e8s chaque message envoy\u00e9",
        "Support dark mode",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))
    st.append(Paragraph("Fichiers cr\u00e9\u00e9s", s["FH"]))
    st.append(ftable([
        ("QuotaIndicator.tsx", "Composant React (159 lignes)"),
        ("QuotaIndicator.css", "Styles CSS (214 lignes)"),
        ("ui/src/api/usage.ts", "Client API usage (27 lignes)"),
        ("ai/src/routes/usage.py", "Endpoint backend usage (59+ lignes)"),
    ], s))

    # ═══════════════════ SECTION 13 \u2014 QUOTA ENFORCEMENT ═══════════════════
    st.append(Spacer(1,8))
    st.append(Paragraph("13. Enforcement du quota LLM + gestion admin", s["S1"])); st.append(hr())
    st.append(Paragraph(f"Commit : {c('1cc00e10')}", s["B"]))

    st.append(Paragraph("13.1 Backend \u2014 Blocage HTTP 429", s["S2"]))
    for x in [
        f"Fonction {c('_check_quota(db, user_id)')} ajout\u00e9e dans {c('chat.py')}",
        f"Calcule {c('SUM(cost_usd)')} depuis {c('llm_usage')} pour le mois en cours",
        f"Compare au {c('costs_limit')} de l\u2019utilisateur (d\u00e9faut : 5.0 USD)",
        f"Retourne <b>HTTP 429</b> avec message en fran\u00e7ais si quota d\u00e9pass\u00e9",
        f"Appel\u00e9e dans {c('start_chat()')} et {c('continue_chat()')}",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    st.append(Paragraph("13.2 Frontend \u2014 Blocage du bouton Send", s["S2"]))
    for x in [
        f"State {c('quotaExceeded')} dans ChatInterface.tsx",
        f"Callback {c('onQuotaChange')} remonte le pourcentage depuis QuotaIndicator",
        f"Bouton Send d\u00e9sactiv\u00e9 visuellement (classe {c('quota-blocked')} : opacity 0.4, cursor not-allowed)",
        f"D\u00e9tection du status 429 dans le catch de {c('handleSend()')}",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    st.append(Paragraph("13.3 Interface admin", s["S2"]))
    for x in [
        f"Champ {c('costs_limit')} ajout\u00e9 au sch\u00e9ma {c('AdminUpdateUser')}",
        f"S\u00e9rialisation dans {c('serialize_user()')} : retourne costs_limit et costs",
        "Input num\u00e9rique \u00ab\u2009Limite mensuelle (USD)\u2009\u00bb dans le modal d\u2019\u00e9dition (step=0.5, min=0)",
        "Cycle complet : admin augmente la limite \u2192 l\u2019utilisateur est d\u00e9bloqu\u00e9 imm\u00e9diatement",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    # ═══════════════════ SECTION 14 \u2014 LIGHT MODE ═══════════════════
    st.append(PageBreak())
    st.append(Paragraph("14. Mode clair par d\u00e9faut", s["S1"])); st.append(hr())
    st.append(Paragraph(f"Commit : {c('04c148e3')}", s["B"]))
    for x in [
        f"Suppression de la d\u00e9tection de la pr\u00e9f\u00e9rence OS via {c('window.matchMedia')}",
        f"Suppression du listener {c('MediaQueryList.addEventListener(\"change\", ...)')}",
        f"Le hook {c('useTheme.ts')} retourne toujours {c('\"light\"')} par d\u00e9faut",
        f"Les utilisateurs existants conservent leur pr\u00e9f\u00e9rence stock\u00e9e dans {c('localStorage')}",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    # ═══════════════════ SECTION 15 \u2014 CHARTS + BULLETS ═══════════════════
    st.append(Spacer(1,8))
    st.append(Paragraph("15. Graphiques professionnels + correction des puces", s["S1"])); st.append(hr())
    st.append(Paragraph(f"Commits : {c('6de85088')}, {c('422189b1')}", s["B"]))

    st.append(Paragraph("15.1 Graphiques professionnels", s["S2"]))
    for x in [
        f"Remplacement de {c('LineChart')} par {c('AreaChart')} avec remplissage en d\u00e9grad\u00e9 (gradients SVG)",
        f"Composants {c('CustomTooltip')} et {c('PieTooltip')} avec glassmorphism ({c('backdrop-filter: blur(8px)')})",
        f"Helper {c('formatNumber()')} : 1 500 \u2192 1.5K, 2M, 1.5B",
        f"{c('renderPieLabel')} : labels personnalis\u00e9s sur les PieChart",
        f"Palette : {c('#E73C7E')}, {c('#C471ED')}, {c('#A855F7')}, {c('#8B5CF6')}, {c('#7C3AED')}, {c('#6366F1')}",
        "Support dark mode pour axes, grilles et tooltips",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    st.append(Paragraph("15.2 Correction de l\u2019alignement des puces", s["S2"]))
    for x in [
        "Ajout de composants personnalis\u00e9s au ReactMarkdown <b>principal</b> (ul, ol, li, blockquote, h1-h3, hr, strong)",
        f"CSS : {c('content: \"\u2022\"')} avec {c('position: absolute')} et {c('padding-left: 1.5em')}",
        f"Puces violettes ({c('#7C3AED')}) premier niveau, cercles ({c('#a78bfa')}) deuxi\u00e8me niveau",
        f"Suppression du {c('list-style-type')} natif pour \u00e9viter les doubles puces",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    # ═══════════════════ SECTION 16 \u2014 JOB TITLE ═══════════════════
    st.append(Spacer(1,8))
    st.append(Paragraph("16. Fonction utilisateur + contexte chat + signature email", s["S1"])); st.append(hr())
    st.append(Paragraph(f"Statut : {o('\u00c0 commiter')}", s["B"]))

    st.append(Paragraph("16.1 Champ job_title dans la base de donn\u00e9es", s["S2"]))
    for x in [
        f"Colonne {c('job_title = Column(String, nullable=True)')} ajout\u00e9e dans {c('UserModel')}",
        f"Migration Alembic : {c('a1b2c3d4e5f6_add_job_title_to_users.py')}",
        "Colonne ajout\u00e9e en direct sur la base dev via ALTER TABLE",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    st.append(Paragraph("16.2 API backend", s["S2"]))
    for x in [
        f"Sch\u00e9ma Pydantic : {c('job_title: str | None')} dans {c('AdminUpdateUser')} et {c('UserOut')}",
        f"S\u00e9rialisation dans {c('serialize_user()')} : retourne {c('job_title')}",
        f"Self-update : {c('update_own_profile()')} g\u00e8re {c('payload.job_title')}",
        f"Admin-update : {c('update_user()')} g\u00e8re \u00e9galement {c('payload.job_title')}",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    st.append(Paragraph("16.3 Injection dans le system prompt du LLM", s["S2"]))
    for x in [
        f"Section \u00ab\u2009Current User Context\u2009\u00bb inject\u00e9e dans {c('build_system_prompt()')}",
        "Contient : nom complet, fonction/titre, email",
        f"Le {c('sender_info')} est r\u00e9solu <b>avant</b> la cr\u00e9ation de l\u2019agent (inversion des \u00e9tapes 7 et 8)",
        "Permet au chatbot de personnaliser ses r\u00e9ponses et signer correctement les emails",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    st.append(Paragraph("16.4 Signature email professionnelle", s["S2"]))
    ba = [
        [Paragraph("<b>Avant</b>", s["TH"]), Paragraph("<b>Apr\u00e8s</b>", s["TH"])],
        [Paragraph("R\u00f4le syst\u00e8me : Admin / User", s["TC"]),
         Paragraph("Fonction r\u00e9elle : CEO, CFO, etc.", s["TC"])],
        [Paragraph("Emojis Unicode (enveloppe, lien, \u00e9pingle)", s["TC"]),
         Paragraph("Labels textuels : Email:, Web:, Adresse:, T\u00e9l:", s["TC"])],
    ]
    bat = Table(ba, colWidths=[AV*0.5, AV*0.5])
    bat.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,0),PURPLE),
        ("BACKGROUND",(0,1),(0,-1),RED_BG), ("BACKGROUND",(1,1),(1,-1),GREEN_BG),
        ("GRID",(0,0),(-1,-1),0.3,MGRAY), ("TOPPADDING",(0,0),(-1,-1),5),
        ("BOTTOMPADDING",(0,0),(-1,-1),5), ("LEFTPADDING",(0,0),(-1,-1),8),
        ("VALIGN",(0,0),(-1,-1),"MIDDLE")]))
    st.append(bat)

    st.append(Paragraph("16.5 Page Profil frontend", s["S2"]))
    for x in [
        "Champ \u00ab\u2009Fonction / Titre\u2009\u00bb \u00e9ditable dans la page Profil",
        f"Traductions i18n 4 langues : fran\u00e7ais, anglais, espagnol, allemand",
        f"Sauvegarde via {c('updateOwnProfile()')} avec {c('job_title: jobTitle')}",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    st.append(Paragraph("16.6 Fichiers modifi\u00e9s (section 16)", s["FH"]))
    st.append(ftable([
        ("ai/.../db/models.py", "Colonne job_title dans UserModel"),
        ("ai/.../schema/users.py", "job_title dans AdminUpdateUser et UserOut"),
        ("ai/.../routes/users.py", "S\u00e9rialisation + update 2 endpoints"),
        ("ai/.../routes/chat.py", "job_title dans sender_info + r\u00e9solution avant agent"),
        ("ai/.../chat_service_v2.py", "Param\u00e8tre sender_info dans create_agent_instance()"),
        ("ai/.../services/agent.py", "Param\u00e8tre sender_info dans create_generic_agent()"),
        ("ai/.../prompt.py", "Section \u2018Current User Context\u2019 dans build_system_prompt()"),
        ("ai/.../graph_mail_service.py", "job_title remplace role + label T\u00e9l:"),
        ("ai/.../email_signature.html", "Labels textuels professionnels (Email:, Web:, Adresse:)"),
        ("ai/migrations/versions/...", "Migration Alembic pour job_title"),
        ("ui/src/types.ts", "job_title dans l\u2019interface User"),
        ("ui/src/api/users.ts", "job_title dans AdminUpdateUserPayload"),
        ("ui/.../ProfilePage.tsx", "Champ Fonction/Titre avec i18n 4 langues"),
    ], s, 0.38, 0.62))

    # ═══════════════════ ARCHITECTURE ═══════════════════
    st.append(PageBreak())
    st.append(Paragraph("Architecture : flux du contexte utilisateur", s["S1"])); st.append(hr())
    st.extend(steps([
        ("1", "Saisie dans /profile", "L\u2019utilisateur saisit sa fonction (CEO, CFO...) dans le champ \u00ab\u2009Fonction / Titre\u2009\u00bb"),
        ("2", "Sauvegarde en base", f"PUT /users/{{id}}/profile \u2192 {c('record.job_title = payload.job_title')} \u2192 {c('db.commit()')}"),
        ("3", "R\u00e9solution du contexte", f"{c('_resolve_sender_context()')} charge les infos depuis la table {c('users')}"),
        ("4", "Injection dans le prompt", f"{c('build_system_prompt()')} ajoute la section \u2018Current User Context\u2019"),
        ("5", "Chat personnalis\u00e9", "Le LLM conna\u00eet l\u2019identit\u00e9 de l\u2019utilisateur et adapte ses r\u00e9ponses"),
        ("6", "Emails professionnels", "La signature affiche la fonction r\u00e9elle au lieu du r\u00f4le syst\u00e8me"),
    ]))

    st.append(Spacer(1,10))
    st.append(Paragraph("Architecture : flux du quota LLM", s["S1"])); st.append(hr())
    st.extend(steps([
        ("1", "Consommation LLM", f"Chaque appel enregistre son co\u00fbt dans {c('llm_usage')} (user_id, cost_usd, timestamp)"),
        ("2", "Affichage quota", f"{c('QuotaIndicator')} affiche le pourcentage et remonte {c('onQuotaChange')}"),
        ("3", "Blocage frontend", "Si quota \u2265 100% : bouton Send d\u00e9sactiv\u00e9, handleSend() refuse l\u2019envoi"),
        ("4", "Blocage backend", f"{c('_check_quota()')} v\u00e9rifie SUM(cost_usd) vs costs_limit \u2192 HTTP 429"),
        ("5", "D\u00e9blocage admin", "L\u2019admin modifie costs_limit depuis /admin \u2192 d\u00e9blocage imm\u00e9diat"),
    ], PINK))

    st.append(Spacer(1,10))
    st.append(Paragraph("Architecture : syst\u00e8me multi-agents", s["S1"])); st.append(hr())
    st.extend(steps([
        ("1", "\u00c9diteur visuel", "L\u2019utilisateur cr\u00e9e une \u00e9quipe via le canvas React Flow (drag & drop)"),
        ("2", "D\u00e9finition des n\u0153uds", "Chaque agent est un n\u0153ud avec position, r\u00f4le et ordre d\u2019ex\u00e9cution"),
        ("3", "Connexions", "Les ar\u00eates d\u00e9finissent le flux de donn\u00e9es entre agents"),
        ("4", "Sauvegarde", "PUT /agent-teams/{id}/layout sauvegarde le layout complet (membres + connexions)"),
        ("5", "Int\u00e9gration chat", "Les \u00e9quipes apparaissent dans le dropdown @ mention avec badge TEAM"),
    ], BLUE))

    # ═══════════════════ HISTORIQUE DES COMMITS ═══════════════════
    st.append(PageBreak())
    st.append(Paragraph("Historique complet des commits (24)", s["S1"])); st.append(hr())

    commits = [
        ("5843772c", "feat(ui): add comprehensive dark mode support across the entire platform"),
        ("4c49a5e2", "feat(ui): complete dark mode for Recruiter, Bank Agent + fix CSS import"),
        ("af5b9b6a", "feat(ui): add dark mode for Admin and SuperAdmin pages"),
        ("5911d2f8", "feat(ui): replace sidebar logos with intelligo! by MindState AI branding"),
        ("40260cee", "fix(ui): dashboard icon dark mode \u2014 use currentColor + CSS class"),
        ("a34c2a72", "fix(ui): add dark mode support for Workspace pages"),
        ("6a94cd11", "feat(ui): add full-screen voice assistant overlay with animated orb"),
        ("a01a7357", "fix(ui): dark mode for conversation list \u2014 remove inline styles, fix active item"),
        ("d697bfcb", "feat(ui): merge sidebars, compact layout, resizable splitter & dynamic greetings"),
        ("ffa8bad8", "fix(ui): unify sidebar nav styling between dashboard and conversations routes"),
        ("f2a646c4", "feat(ui): polished chat streaming experience \u2014 cursor, smart scroll, compact input"),
        ("813cc976", "feat(ui): redesign PDF export & clean user message bubble"),
        ("facaedf4", "fix(ui): force light mode on PDF export when in dark mode"),
        ("96aa6d3e", "feat: add Agent Team Builder with visual workflow canvas and chat integration"),
        ("1e4cd498", "style: compact @ mention dropdown \u2014 smaller avatars, tighter spacing"),
        ("d2cc5dc7", "feat: add Agents/Teams tab buttons in @ mention dropdown"),
        ("35481a74", "feat: live agent activity tracking \u2014 show tool execution timeline during streaming"),
        ("f0a50e7d", "feat: smart tool suggestion \u2014 propose tool activation with Accept/Refuse"),
        ("280e0834", "feat: premium UI/UX for chatbot response rendering"),
        ("ad73e87c", "feat: add monthly quota consumption indicator with model breakdown"),
        ("1cc00e10", "feat: enforce monthly quota limit with admin-configurable costs_limit"),
        ("04c148e3", "fix: default to light mode for new users instead of following OS preference"),
        ("6de85088", "fix: bullet alignment + professional chart rendering with gradients and tooltips"),
        ("422189b1", "fix: proper bullet alignment using native ::marker with high-specificity selectors"),
    ]
    cm_data = [[Paragraph("<b>Hash</b>", s["TH"]), Paragraph("<b>Message</b>", s["TH"])]]
    for h, m in commits:
        cm_data.append([Paragraph(f'<font face="Courier" size="7">{h}</font>', s["TC"]),
                        Paragraph(m, s["TC"])])
    cm_t = Table(cm_data, colWidths=[AV*0.15, AV*0.85])
    cm_st = [("BACKGROUND",(0,0),(-1,0),PURPLE), ("GRID",(0,0),(-1,-1),0.3,MGRAY),
             ("TOPPADDING",(0,0),(-1,-1),3), ("BOTTOMPADDING",(0,0),(-1,-1),3),
             ("LEFTPADDING",(0,0),(-1,-1),5), ("VALIGN",(0,0),(-1,-1),"TOP")]
    for i in range(1,len(cm_data)):
        if i%2==0: cm_st.append(("BACKGROUND",(0,i),(-1,i),LGRAY))
    cm_t.setStyle(TableStyle(cm_st)); st.append(cm_t)

    # ═══════════════════ R\u00c9CAPITULATIF ═══════════════════
    st.append(PageBreak())
    st.append(Paragraph("R\u00e9capitulatif g\u00e9n\u00e9ral", s["S1"])); st.append(hr())

    # Stats
    recap = [
        [Paragraph("<b>M\u00e9trique</b>", s["TH"]), Paragraph("<b>Valeur</b>", s["TH"])],
        [Paragraph("Fonctionnalit\u00e9s impl\u00e9ment\u00e9es", s["TC"]), Paragraph("<b>16</b>", s["TC"])],
        [Paragraph("Commits pouss\u00e9s", s["TC"]), Paragraph("<b>24</b>", s["TC"])],
        [Paragraph("Fichiers cr\u00e9\u00e9s", s["TC"]), Paragraph("<b>17</b>", s["TC"])],
        [Paragraph("Fichiers modifi\u00e9s", s["TC"]), Paragraph("<b>52</b>", s["TC"])],
        [Paragraph("Total fichiers touch\u00e9s", s["TC"]), Paragraph("<b>69</b>", s["TC"])],
        [Paragraph("Lignes ajout\u00e9es", s["TC"]), Paragraph("<b>+12 420</b>", s["TC"])],
        [Paragraph("Lignes supprim\u00e9es", s["TC"]), Paragraph("<b>\u22123 173</b>", s["TC"])],
        [Paragraph("Migrations DB", s["TC"]), Paragraph("<b>1</b> (job_title)", s["TC"])],
        [Paragraph("Nouveaux mod\u00e8les DB", s["TC"]), Paragraph("<b>3</b> (AgentTeam, AgentTeamMember, AgentTeamConnection)", s["TC"])],
        [Paragraph("Endpoints API cr\u00e9\u00e9s", s["TC"]), Paragraph("<b>8</b> (CRUD \u00e9quipes multi-agents)", s["TC"])],
        [Paragraph("Langues i18n", s["TC"]), Paragraph("<b>4</b> (FR, EN, ES, DE)", s["TC"])],
    ]
    rt = Table(recap, colWidths=[AV*0.42, AV*0.58])
    rst = [("BACKGROUND",(0,0),(-1,0),PURPLE), ("GRID",(0,0),(-1,-1),0.3,MGRAY),
           ("TOPPADDING",(0,0),(-1,-1),5), ("BOTTOMPADDING",(0,0),(-1,-1),5),
           ("LEFTPADDING",(0,0),(-1,-1),8), ("VALIGN",(0,0),(-1,-1),"MIDDLE")]
    for i in range(1,len(recap)):
        if i%2==0: rst.append(("BACKGROUND",(0,i),(-1,i),VERY_LIGHT))
    rt.setStyle(TableStyle(rst)); st.append(rt)

    st.append(Spacer(1,14))
    st.append(Paragraph("Technologies utilis\u00e9es", s["S2"]))
    for x in [
        "<b>Backend</b> : Python 3.11, FastAPI, SQLAlchemy ORM, Alembic, LangChain",
        "<b>Base de donn\u00e9es</b> : PostgreSQL (Docker), tables users, llm_usage, agent_teams, conversations",
        "<b>Frontend</b> : React 18, TypeScript, React Flow, Recharts, ReactMarkdown, CSS3",
        "<b>Infrastructure</b> : Docker Compose, Nginx, MinIO, Keycloak (authentification)",
        "<b>APIs LLM</b> : OpenAI (GPT-4), Anthropic (Claude), Google AI (Gemini) via LangChain",
        "<b>Email</b> : Microsoft Graph API (envoi via OAuth2), templates HTML de signature",
        "<b>Voix</b> : Web Speech API (reconnaissance vocale navigateur)",
        "<b>Outils</b> : Git, Docker, Alembic, npm/Vite",
    ]:
        st.append(Paragraph(x, s["BL"], bulletText="\u2022"))

    # ── LISTE COMPL\u00c8TE DES FICHIERS ──
    st.append(Spacer(1,12))
    st.append(Paragraph("Liste compl\u00e8te de tous les fichiers cr\u00e9\u00e9s", s["S2"]))
    nf = [
        "ai/src/generic_agents/api/routes/teams.py",
        "ai/src/generic_agents/api/schema/teams.py",
        "ai/src/routes/usage.py",
        "ai/migrations/versions/a1b2c3d4e5f6_add_job_title_to_users.py",
        "ui/src/api/agentTeams.ts",
        "ui/src/api/usage.ts",
        "ui/src/components/AgentTeam/AgentNode.tsx",
        "ui/src/components/AgentTeam/AgentTeamBuilder.css",
        "ui/src/components/AgentTeam/AgentTeamBuilder.tsx",
        "ui/src/components/Conversation/QuotaIndicator.css",
        "ui/src/components/Conversation/QuotaIndicator.tsx",
        "ui/src/components/Conversation/VoiceAssistantOverlay.css",
        "ui/src/components/Conversation/VoiceAssistantOverlay.tsx",
        "ui/src/components/Sidebar/ConversationPanel.tsx",
        "ui/src/constants/staticAgents.ts",
        "ui/src/contexts/ConversationSidebarContext.tsx",
        "ui/src/dark-mode-overrides.css",
        "ui/src/hooks/ThemeContext.tsx",
        "ui/src/hooks/useTheme.ts",
    ]
    for f in nf:
        st.append(Paragraph(f'<font face="Courier" size="7.5">{f}</font>',
            ParagraphStyle("FI", fontSize=7.5, leading=10, textColor=TXT, leftIndent=10, spaceAfter=1, fontName="DMSans")))

    # FIN
    st.append(Spacer(1,30))
    st.append(HRFlowable(width="40%", thickness=1, color=PURPLE, spaceAfter=8, spaceBefore=8, hAlign="CENTER"))
    st.append(Paragraph("Fin du rapport",
        ParagraphStyle("End", fontSize=10, leading=14, textColor=GRAY, alignment=TA_CENTER, fontName="DMSans-Light")))

    doc.build(st, onFirstPage=hf, onLaterPages=hf)
    print(f"PDF g\u00e9n\u00e9r\u00e9 : {OUT}")
    print(f"Pages : {doc.page}")


if __name__ == "__main__":
    build()
