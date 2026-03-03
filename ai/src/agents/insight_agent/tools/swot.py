# ai/src/agents/insight_agent/tools/swot.py
import os
import base64
import webbrowser

from dotenv import load_dotenv
from langchain.tools import tool

from ..agent.llm_client import tools_llm
from ..agent.prompts import SWOT_PROMPT
from ..tools.web_search import web_search
from ..utils.logger import log
from ai.src.utils.signed_urls import sign_url

load_dotenv()

# Template directory (read-only, OK to keep)
TEMPLATES_DIR = os.path.join(os.path.dirname(__file__), "../templates")

# Base URL from environment
BASE_URL = os.getenv("BASE_URL")


def _save_swot_to_db(html_content: str):
    """Save SWOT HTML to database using current context."""
    from ..tools.report import _CURRENT_CONVERSATION_ID, _CURRENT_DB_SESSION

    if not _CURRENT_CONVERSATION_ID or not _CURRENT_DB_SESSION:
        log.warning("[SWOT_TOOL] No context for DB save")
        return False

    try:
        from ..services.conversation_service import save_swot
        save_swot(_CURRENT_CONVERSATION_ID, html_content, _CURRENT_DB_SESSION)
        log.info(f"[SWOT_TOOL] SWOT saved to DB - conversation_id: {_CURRENT_CONVERSATION_ID}")
        return True
    except Exception as e:
        log.error(f"[SWOT_TOOL] Failed to save SWOT to DB: {e}")
        return False


@tool
def generate_swot(query: str) -> str:
    """Generates SWOT for a company/topic and returns a link to view it."""
    from ..tools.report import _CURRENT_CONVERSATION_ID

    log.info(f"[SWOT_TOOL] Generating SWOT analysis for: {query}")

    # 1. Perform web search
    web_content = web_search.run(query)

    # 2. LLM prompt
    swot_prompt = SWOT_PROMPT.format(query=query, web_content=web_content)
    swot_text = tools_llm.invoke(swot_prompt).content

    # 3. Parse SWOT into sections
    sections = {"Strengths": [], "Weaknesses": [], "Opportunities": [], "Threats": []}
    current_section = None
    
    for line in swot_text.splitlines():
        line = line.strip()
        if not line:
            continue
        lline = line.lower()
        if "strength" in lline:
            current_section = "Strengths"
            continue
        elif "weakness" in lline:
            current_section = "Weaknesses"
            continue
        elif "opportunities" in lline:
            current_section = "Opportunities"
            continue
        elif "threats" in lline:
            current_section = "Threats"
            continue
        elif line.startswith("-") and current_section:
            sections[current_section].append(line[1:].strip())

    # 4. Programmatic fallback for empty blocks + Limit to 5 bullets
    fallbacks = {
        "Strengths": "Available public sources do not provide sufficient evidence of a distinctive internal strength.",
        "Weaknesses": "Based on available sources, no specific internal limitations can be reliably identified.",
        "Opportunities": "Publicly available market information does not indicate a concrete opportunity at this time.",
        "Threats": "Based on available public sources, no specific external risk can be substantiated."
    }

    for k in sections:
        if not sections[k]:
            sections[k] = [fallbacks[k]]
        else:
            sections[k] = sections[k][:5]

    # 5. Load HTML template
    template_file = os.path.join(TEMPLATES_DIR, "swot.html")
    try:
        with open(template_file, "r", encoding="utf-8") as f:
            html_template = f.read()
    except FileNotFoundError:
        log.error(f"[SWOT_TOOL] Template not found at {template_file}")
        return f"Error: SWOT template not found at {template_file}"

    # Load Logo
    logo_path = os.path.join(TEMPLATES_DIR, "logo.png")
    logo_base64 = ""
    if os.path.exists(logo_path):
        with open(logo_path, "rb") as img_file:
            logo_base64 = base64.b64encode(img_file.read()).decode('utf-8')

    # 6. Replace placeholders with actual SWOT bullets
    html_filled = html_template.replace(
        "[Your Topic Here]", query
    ).replace(
        '<li>Example strength </li>', "\n".join(f"<li>{b}</li>" for b in sections["Strengths"])
    ).replace(
        '<li>Example weakness </li>', "\n".join(f"<li>{b}</li>" for b in sections["Weaknesses"])
    ).replace(
        '<li>Example opportunity </li>', "\n".join(f"<li>{b}</li>" for b in sections["Opportunities"])
    ).replace(
        '<li>Example threat </li>', "\n".join(f"<li>{b}</li>" for b in sections["Threats"])
    ).replace("{{LOGO_BASE64}}", logo_base64)

    # 7. Save to database
    _save_swot_to_db(html_filled)

    # 8. Build signed URL
    if not _CURRENT_CONVERSATION_ID:
        log.warning("[SWOT_TOOL] No conversation_id available, SWOT URL may not work correctly")
        swot_url = f"{BASE_URL}/ai/insight/generated_swot.html"
    else:
        swot_url = sign_url(
            f"{BASE_URL}/ai/insight/generated_swot.html",
            _CURRENT_CONVERSATION_ID
        )

        # Open report in browser
        try:
            webbrowser.open(swot_url)
            log.info(f"[SWOT_TOOL] Opened SWOT analysis in browser: {swot_url}")
        except Exception as e:
            log.warning(f"[SWOT_TOOL] Error opening browser: {e}")
            log.info(f"[SWOT_TOOL] Manual URL access available at: {swot_url}")

    return f"✅ **SWOT analysis is ready!** Topic: {query}\n\n[View SWOT Analysis]({swot_url})"
