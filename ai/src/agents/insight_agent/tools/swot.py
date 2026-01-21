import os
import webbrowser
import base64

from langchain.tools import tool

from ..agent.llm_client import tools_llm
from ..agent.prompts import SWOT_PROMPT
from ..tools.web_search import web_search
from ..utils.logger import log

# Template and output directory
TEMPLATES_DIR = os.path.join(os.path.dirname(__file__), "../templates")
OUTPUTS_DIR = os.path.join(os.path.dirname(__file__), "../outputs")
os.makedirs(OUTPUTS_DIR, exist_ok=True)


@tool
def generate_swot(query: str) -> str:
    """Generates SWOT for a company/topic and opens it in the browser."""
    log.info(f"Generating SWOT analysis for: {query}")

    # 1. Perform web search
    web_content = web_search.run(query)

    # 2. LLM prompt: force 5 bullets per quadrant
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

    # 4. Fallback if a quadrant is empty
    for k in sections:
        if not sections[k]:
            sections[k] = ["No verifiable data found."] * 5
        else:
            sections[k] = sections[k][:5]  # ensure max 5 bullets

    # Enforce minimum bullets per quadrant
    for k in sections:
        if len(sections[k]) < 2:
            base = (
                sections[k][0]
                if sections[k]
                else "Limited publicly disclosed data creates strategic uncertainty"
            )
            while len(sections[k]) < 2:
                sections[k].append(
                    f"{base} (impact amplified by limited transparency)"
                )
        sections[k] = sections[k][:5]

    # 5. Load HTML template
    template_file = os.path.join(TEMPLATES_DIR, "swot.html")
    try:
        with open(template_file, "r", encoding="utf-8") as f:
            html_template = f.read()
    except FileNotFoundError:
        log.error(f"SWOT template not found at {template_file}")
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

    # 7. Save HTML and open in browser
    output_file = os.path.join(OUTPUTS_DIR, "swot.html")
    with open(output_file, 'w', encoding="utf-8") as f:
        f.write(html_filled)

    webbrowser.open(f"file:///{os.path.abspath(output_file)}")

    log.info(f"SWOT analysis saved to {output_file}")
    return f"SWOT dynamically generated and saved in 'outputs/swot.html' for: {query}"
