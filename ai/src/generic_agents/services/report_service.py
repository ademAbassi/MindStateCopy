# ai/src/generic_agents/services/report_service.py
"""
Discussion Report Generator.

Generates a comprehensive, premium-quality HTML report from a conversation,
including: executive summary, topics, key insights, tools used,
recommendations, and the full conversation body.
"""
import base64
import json
import os
import re
from datetime import datetime
from pathlib import Path
from typing import List, Optional

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI
from sqlalchemy.orm import Session

from ..db.models import Conversation
from ..services.agent import get_chat_history
from ..utils.logger import log

# ── Template path ───────────────────────────────────────────────
_TEMPLATE_DIR = Path(__file__).resolve().parent.parent / "templates"
_REPORT_TEMPLATE = _TEMPLATE_DIR / "discussion_report_template.html"
_LOGO_PATH = _TEMPLATE_DIR / "logo_mindstate.png"

# ── Tool label mapping (for human-readable display) ─────────────
_TOOL_DISPLAY = {
    "tavily_search_results_json": "🔍 Recherche Web (Tavily)",
    "web_search": "🔍 Recherche Web",
    "tavily_search": "🔍 Recherche Web (Tavily)",
    "file_search": "📁 Recherche dans les fichiers",
    "code_interpreter": "💻 Interpréteur de code",
    "send_email": "📧 Envoi d'email",
    "email_tool": "📧 Envoi d'email",
    "teams_tool": "📨 Envoi via Teams",
    "slack_tool": "💬 Envoi via Slack",
    "github_tools": "🐙 Appel GitHub",
}


def _load_logo_base64() -> str:
    """Load the logo as base64 string."""
    try:
        with open(_LOGO_PATH, "rb") as f:
            return base64.b64encode(f.read()).decode("utf-8")
    except Exception:
        return ""


def _extract_tools_from_messages(messages) -> list[dict]:
    """
    Extract tool usage information from conversation messages.
    Looks for tool_calls in AI messages and tool response messages.
    """
    tools_used = {}

    for msg in messages:
        # Check for tool calls in AI messages
        if hasattr(msg, "additional_kwargs"):
            tool_calls = msg.additional_kwargs.get("tool_calls", [])
            for tc in tool_calls:
                fn_name = tc.get("function", {}).get("name", "") if isinstance(tc, dict) else ""
                if fn_name and fn_name not in tools_used:
                    tools_used[fn_name] = {
                        "name": fn_name,
                        "display_name": _TOOL_DISPLAY.get(fn_name, fn_name),
                        "count": 0,
                    }
                if fn_name:
                    tools_used[fn_name]["count"] += 1

        # Check message type for tool messages
        if hasattr(msg, "type") and msg.type == "tool":
            tool_name = getattr(msg, "name", "")
            if tool_name and tool_name not in tools_used:
                tools_used[tool_name] = {
                    "name": tool_name,
                    "display_name": _TOOL_DISPLAY.get(tool_name, tool_name),
                    "count": 0,
                }
            if tool_name:
                tools_used[tool_name]["count"] += 1

    return list(tools_used.values())


def _format_conversation_html(messages) -> str:
    """Format messages as styled HTML blocks."""
    html_parts = []
    for msg in messages:
        if msg.type == "system":
            continue

        role = msg.type  # "human" or "ai"
        css_class = "human" if role == "human" else "ai"
        role_label = "Utilisateur" if role == "human" else "Assistant IA"

        content = msg.content or ""
        # Basic markdown-to-html (bold, italic, code, lists)
        content = _simple_md_to_html(content)

        html_parts.append(f'''<div class="msg-block {css_class}">
    <div class="msg-role">{role_label}</div>
    <div class="msg-content">{content}</div>
</div>''')

    return "\n".join(html_parts)


def _simple_md_to_html(text: str) -> str:
    """Convert basic markdown to HTML."""
    import html as html_mod

    # Escape HTML first
    text = html_mod.escape(text)

    # Code blocks (```)
    text = re.sub(
        r'```(\w*)\n(.*?)```',
        lambda m: f'<pre><code>{m.group(2)}</code></pre>',
        text, flags=re.DOTALL
    )

    # Inline code
    text = re.sub(r'`([^`]+)`', r'<code>\1</code>', text)

    # Bold
    text = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', text)

    # Italic
    text = re.sub(r'\*(.+?)\*', r'<em>\1</em>', text)

    # Headers (### -> h3, ## -> h2)
    text = re.sub(r'^### (.+)$', r'<h3>\1</h3>', text, flags=re.MULTILINE)
    text = re.sub(r'^## (.+)$', r'<h2>\1</h2>', text, flags=re.MULTILINE)

    # Bullet lists
    lines = text.split('\n')
    result = []
    in_list = False
    for line in lines:
        stripped = line.strip()
        if re.match(r'^[-•*]\s+', stripped):
            if not in_list:
                result.append('<ul>')
                in_list = True
            item = re.sub(r'^[-•*]\s+', '', stripped)
            result.append(f'<li>{item}</li>')
        else:
            if in_list:
                result.append('</ul>')
                in_list = False
            if stripped:
                if not stripped.startswith('<'):
                    result.append(f'<p>{stripped}</p>')
                else:
                    result.append(stripped)
            else:
                result.append('')
    if in_list:
        result.append('</ul>')

    return '\n'.join(result)


def _build_tools_html(tools: list[dict]) -> str:
    """Build the tools grid HTML (SDM-style cards, brand-gradient icon)."""
    if not tools:
        return (
            '<div class="content-block">'
            '<p style="color:#8C8C8C;font-style:italic;margin:0;">'
            'Aucun outil externe utilisé dans cette discussion.'
            '</p></div>'
        )

    cards = []
    for tool in tools:
        count_badge = (
            f'<span class="tool-badge">×{tool["count"]}</span>'
            if tool["count"] > 1 else ''
        )
        cards.append(
            f'<div class="tool-card">'
            f'<div class="tool-name">'
            f'<span class="tool-icon">'
            f'<svg viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
            f'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>'
            f'</svg>'
            f'</span>'
            f'{tool["display_name"]}'
            f'</div>'
            f'{count_badge}'
            f'</div>'
        )

    return f'<div class="tools-grid">{"".join(cards)}</div>'


async def generate_discussion_report(
    conversation_id: str,
    user_id: str,
    db: Session,
) -> str:
    """
    Generate a premium HTML report for a conversation.

    1. Retrieves all messages
    2. Uses LLM to generate executive summary, topics, insights, recommendations
    3. Extracts tool usage
    4. Renders into HTML template

    Returns the complete HTML string.
    """
    log.info(f"[REPORT] Generating discussion report for conversation: {conversation_id}")

    # 1. Get conversation metadata
    conversation = db.get(Conversation, conversation_id)
    if not conversation:
        raise ValueError("Conversation not found")

    if conversation.user_id != user_id:
        if not conversation.is_shared:
            raise PermissionError("Unauthorized access to conversation")

    # 2. Get all messages
    chat_history = get_chat_history(conversation_id)
    messages = chat_history.messages

    # Filter non-system messages for display
    display_messages = [m for m in messages if m.type != "system"]

    if not display_messages:
        raise ValueError("No messages in this conversation")

    human_count = sum(1 for m in display_messages if m.type == "human")
    ai_count = sum(1 for m in display_messages if m.type == "ai")

    # 3. Extract tool usage
    tools_used = _extract_tools_from_messages(messages)

    # 4. Build conversation text for LLM analysis
    conv_text_parts = []
    for msg in display_messages:
        role = "USER" if msg.type == "human" else "ASSISTANT"
        content = msg.content or ""
        if len(content) > 3000:
            content = content[:3000] + "... [tronqué]"
        conv_text_parts.append(f"[{role}]: {content}")

    conv_text = "\n\n".join(conv_text_parts)

    # Limit total text for LLM
    if len(conv_text) > 30000:
        conv_text = conv_text[:30000] + "\n\n... [conversation tronquée pour l'analyse]"

    # 5. Call LLM for analysis
    analysis = await _analyze_conversation(conv_text, tools_used, conversation.title)

    # 6. Build the HTML
    template_html = _REPORT_TEMPLATE.read_text(encoding="utf-8")

    # KPI cards — SDM-style (label uppercase muted + big bold value)
    stats_html = f'''
    <div class="kpi-card">
        <div class="kpi-label">Messages total</div>
        <div class="kpi-value">{len(display_messages)}</div>
    </div>
    <div class="kpi-card">
        <div class="kpi-label">Questions utilisateur</div>
        <div class="kpi-value">{human_count}</div>
    </div>
    <div class="kpi-card">
        <div class="kpi-label">Réponses assistant</div>
        <div class="kpi-value">{ai_count}</div>
    </div>
    <div class="kpi-card{' is-green' if tools_used else ''}">
        <div class="kpi-label">Outils mobilisés</div>
        <div class="kpi-value{' is-green' if tools_used else ''}">{len(tools_used)}</div>
    </div>
    '''

    # Replace placeholders
    now = datetime.now()
    report_html = template_html.replace("{{REPORT_TITLE}}", analysis.get("title", conversation.title or "Rapport de Discussion"))
    report_html = report_html.replace("{{DATE}}", now.strftime("%d %B %Y à %H:%M"))
    report_html = report_html.replace("{{MESSAGE_COUNT}}", str(len(display_messages)))
    report_html = report_html.replace("{{TOOL_COUNT}}", str(len(tools_used)))
    report_html = report_html.replace("{{STATS_HTML}}", stats_html)
    report_html = report_html.replace("{{SUMMARY_HTML}}", analysis.get("summary_html", ""))
    report_html = report_html.replace("{{TOPICS_HTML}}", analysis.get("topics_html", ""))
    report_html = report_html.replace("{{INSIGHTS_HTML}}", analysis.get("insights_html", ""))
    report_html = report_html.replace("{{TOOLS_HTML}}", _build_tools_html(tools_used))
    report_html = report_html.replace("{{RECOMMENDATIONS_HTML}}", analysis.get("recommendations_html", ""))
    report_html = report_html.replace("{{CONVERSATION_HTML}}", _format_conversation_html(display_messages))
    report_html = report_html.replace("{{LOGO_BASE64}}", _load_logo_base64())

    log.info(f"[REPORT] Report HTML generated successfully for conversation: {conversation_id}")
    return report_html


async def generate_discussion_report_pdf(
    conversation_id: str,
    user_id: str,
    db: Session,
) -> bytes:
    """
    Generate a premium PDF report for a conversation.

    1. Generates HTML report
    2. Renders to PDF via Playwright Chromium (headless)

    Returns PDF bytes.
    """
    import asyncio
    from playwright.async_api import async_playwright

    # 1. Generate the HTML
    report_html = await generate_discussion_report(conversation_id, user_id, db)

    # 2. Convert HTML → PDF via Playwright
    log.info(f"[REPORT] Converting report to PDF via Playwright...")

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page()

        # Set content and wait for fonts to load
        await page.set_content(report_html, wait_until="networkidle")

        # Small delay for font rendering
        await asyncio.sleep(1)

        # Generate PDF — A4, SDM-style visual grammar:
        # - no Playwright-drawn top header (the body owns the brand gradient band)
        # - minimal muted footer with page numbers + confidential tag
        pdf_bytes = await page.pdf(
            format="A4",
            print_background=True,
            margin={
                "top": "5mm",
                "bottom": "16mm",
                "left": "14mm",
                "right": "14mm",
            },
            display_header_footer=True,
            header_template='<div></div>',
            footer_template=(
                '<div style="width:100%;display:flex;justify-content:space-between;'
                'align-items:center;font-family:\'Inter\',\'Helvetica Neue\',Arial,sans-serif;'
                'font-size:8pt;color:#8C8C8C;padding:3mm 14mm 0 14mm;'
                'border-top:0.2mm solid #E5E5E5;">'
                '<span>Intelligo · Rapport conversationnel — Confidentiel</span>'
                '<span>Page <span class="pageNumber"></span> / <span class="totalPages"></span></span>'
                '</div>'
            ),
        )

        await browser.close()

    log.info(f"[REPORT] PDF generated ({len(pdf_bytes)} bytes) for conversation: {conversation_id}")
    return pdf_bytes


async def _analyze_conversation(
    conv_text: str,
    tools_used: list[dict],
    title: Optional[str] = None,
) -> dict:
    """
    Use LLM to analyze the conversation and produce structured sections.
    Returns dict with HTML content for each section.
    """
    tools_list = ", ".join(t["display_name"] for t in tools_used) if tools_used else "Aucun"

    system_prompt = """Tu es un expert en rédaction de rapports professionnels premium.
Tu dois analyser une conversation entre un utilisateur et un assistant IA et produire un rapport structuré de très haute qualité.

Tu dois retourner un JSON avec les clés suivantes :
- "title": Un titre accrocheur pour le rapport (max 80 caractères)
- "summary_html": Un résumé exécutif détaillé en HTML (2-4 paragraphes avec <p>)
- "topics_html": Les sujets abordés en HTML (utilise <h3> pour chaque sujet et <p> pour les détails)
- "insights_html": Les résultats clés et insights importants en HTML (utilise des <div class="insight-card"><div class="insight-title">Titre</div><div class="insight-desc">Description</div></div>)
- "recommendations_html": Les recommandations et conseils en HTML (utilise <h3> et des <ul><li>)

Règles :
- Écris TOUT en français
- Sois exhaustif et détaillé : inclus TOUS les points importants de la discussion
- Mets en valeur les résultats concrets, les chiffres, les données mentionnées
- Identifie les opinions, conseils et avis donnés par l'assistant
- Le HTML doit être propre, bien structuré, avec des paragraphes clairs
- N'utilise PAS de markdown, uniquement du HTML
- Rends le rapport vraiment utile et premium, comme un rapport Claude PDF de haute qualité
- Si la conversation est technique, inclus les détails techniques importants
- Retourne UNIQUEMENT le JSON, pas de texte avant ni après"""

    user_prompt = f"""Analyse cette conversation et génère le rapport :

Titre de la conversation : {title or "Sans titre"}
Outils utilisés : {tools_list}

--- CONVERSATION ---
{conv_text}
--- FIN ---

Retourne le JSON structuré."""

    try:
        # Use GPT-4o-mini for speed and cost efficiency
        llm = ChatOpenAI(
            model="gpt-4o-mini",
            temperature=0.3,
            max_tokens=4000,
        )

        response = await llm.ainvoke([
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt),
        ])

        # Parse JSON response
        content = response.content.strip()
        # Remove markdown code fences if present
        if content.startswith("```"):
            content = re.sub(r'^```\w*\n?', '', content)
            content = re.sub(r'\n?```$', '', content)

        analysis = json.loads(content)
        return analysis

    except json.JSONDecodeError as e:
        log.error(f"[REPORT] Failed to parse LLM JSON response: {e}")
        # Fallback: return basic structure
        return {
            "title": title or "Rapport de Discussion",
            "summary_html": "<p>Rapport généré automatiquement à partir de la conversation.</p>",
            "topics_html": "<p>Analyse des sujets non disponible.</p>",
            "insights_html": "<p>Analyse des insights non disponible.</p>",
            "recommendations_html": "<p>Recommandations non disponibles.</p>",
        }
    except Exception as e:
        log.error(f"[REPORT] LLM analysis failed: {e}")
        return {
            "title": title or "Rapport de Discussion",
            "summary_html": "<p>Rapport généré automatiquement à partir de la conversation.</p>",
            "topics_html": "<p>Analyse des sujets non disponible.</p>",
            "insights_html": "<p>Analyse des insights non disponible.</p>",
            "recommendations_html": "<p>Recommandations non disponibles.</p>",
        }
