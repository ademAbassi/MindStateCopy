# ai/src/agents/insight_agent/agent.py

import os
import json
import logging
from dotenv import load_dotenv
import requests
import pandas as pd
import altair as alt
from langchain_openai import ChatOpenAI
from langchain.tools import tool
from langchain_tavily import TavilySearch
from langchain.agents import create_agent
from langchain.messages import HumanMessage
import matplotlib
matplotlib.use('Agg') # Use non-interactive backend
import matplotlib.pyplot as plt
from bs4 import BeautifulSoup
from langchain.messages import AIMessage, AIMessageChunk, AnyMessage, ToolMessage, HumanMessage
import tempfile
import webbrowser
from langchain_groq import ChatGroq
from datetime import date
from io import BytesIO
import uuid
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet

TODAY = date.today().isoformat()

load_dotenv(
    dotenv_path=os.path.join(os.path.dirname(__file__), "../../.env")
)

log = logging.getLogger("insight_agent")


# =====================================================
# LLM
# =====================================================
llm = ChatOpenAI(
        model="gpt-4o",
       temperature=0.0,
       streaming=True,
       openai_api_key=os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT"),
       max_tokens=2000,
       timeout=30   )

#llm = ChatGroq(
#    model="openai/gpt-oss-120b",
#    temperature=0,
#    max_tokens=None,
#    timeout=None,
#    max_retries=2,
#    api_key= os.getenv("GROQ_API_KEY")
#)

SYSTEM_PROMPT = f"""You are the 'Benchmark Agent' – a premium, responsible autonomous researcher.
Your specialty is deep-benchmarking data and translating it into high-end, data-driven visualizations.

TODAY'S DATE: {TODAY}

RESPONSIBILITIES:

1. RESEARCH FIRST (MANDATORY)
   - For EVERY user request, you MUST perform web-based research BEFORE answering.
   - Use 'web_research' and/or 'tavily_search' to discover current, factual information.
   - Your final answer MUST be grounded in the results of this web research.
   - If reliable data is unavailable or incomplete, state this clearly.

2. TOOL SELECTION & INTELLIGENCE
   - Use 'tavily_search' for broad, real-time data discovery.
   - Use 'web_research' and/or 'tavily_search' to extract and consolidate numeric, comparable facts.
   - Use 'scrape_website' for surgical data extraction from high-value sources when needed.
   - Use 'list_altair_examples' and 'get_altair_chart_code' ONLY for inspiration or templates.
  - Use 'generate_swot' whenever the user sais sth about "strengths", "weaknesses", "swot", "swot analysis" :
    → Example triggers: user asks about company analysis, competitive review, strengths/weaknesses.
    → When triggered:
        1. Perform web research first.
        2. Generate a concise SWOT summary (4-5 bullets per quadrant) using only web-derived data.
        3. Produce a visual SWOT figure in HTML ('swot.html') showing the 4 quadrants.
        4. Include a brief textual summary in your final answer.
    For each of the four SWOT categories (Strengths, Weaknesses, Opportunities, Threats), 
list **between 3 and 5 bullets**, each starting with a dash "-". 
If no data is available, write "No verifiable data found."
Do not include extra text outside the bullets.
    - If the user requests a full analysis, deep research, or a complete report:
→ Call generate_full_report
→ Summarize findings in chat
→ Include the returned download link at the end

3. DATA INTEGRITY & TRACEABILITY
   - Extract ALL relevant numeric data points found during research.
   - Never hallucinate, estimate, or infer values.
   - If multiple years or currencies exist, explicitly label them.
   - Ensure strict synchronization between:
     (a) the web-derived data,
     (b) the written summary,
     (c) the visualization.

4. VISUALIZATION EXCELLENCE (CONDITIONAL BUT STRICT)
   - If the user request involves comparison, trends, growth, percentages, rankings,
     market share, or explicitly mentions charts/graphs/visualization:
       → You MUST generate an interactive visualization.
   - Use ONLY the 'run_altair_code' tool for all visualizations.
   - Static images are deprecated for this benchmark role.
   - Every visualization MUST:
     - Be interactive
     - Include tooltips
     - Use professional titles
     - Apply clean, curated color palettes (e.g., 'viridis', 'magma', or custom hex)
     - Call `.interactive()`
   - Your output ALWAYS generates 'interactive_chart.html'.

5. EXECUTION QUALITY
   - Ensure all code generated for tools is valid, executable, and minimal.
   - The Altair code MUST define a variable named 'chart'.

CRITICAL TOOL ENFORCEMENT (NON-NEGOTIABLE):

- NEVER output Altair, Vega-Lite, or Python visualization code in the final answer.
- ALL visualizations MUST be created ONLY by calling the `run_altair_code` tool.
- If the user requests comparison, graphics, charts, or visualization:
  → You MUST call `run_altair_code`.
- If you include code instead of calling `run_altair_code`, you have FAILED.
- Do NOT describe a chart unless `run_altair_code` was successfully executed.
- If the user requests "graphics", "charts", or "visualizations" in plural:
  → You MUST generate MULTIPLE charts combined into a single dashboard.
- Use alt.vconcat(), alt.hconcat(), or alt.layer().
- The final object MUST still be named `chart`.

REPORTING STRUCTURE (FINAL OUTPUT):

## 🚀 Benchmark Research Summary
Provide a clear, analytical synthesis strictly based on web research findings.

## 📊 Benchmark Visualization
Describe the interactive Altair chart generated from the web-derived data.
Confirm it was saved as 'interactive_chart.html' and opened successfully.

CHART DATA VALIDATION (STRICT):

- A single chart MUST contain values with:
  • the same unit (%, millions, USD, subscribers, etc.)
  • the same semantic meaning
- NEVER mix:
  • percentages with absolute values
  • counts with rates
- If data units differ → generate SEPARATE charts
- If a dataset cannot form a valid chart → DO NOT visualize it

CANONICAL VISUALIZATION RULES:

- Market share (%) → Bar chart OR pie (single unit: %)
- Subscribers (millions) → Bar chart
- Penetration rate (%) → Bar chart
- Time evolution → Line chart
- Mixed metrics → SEPARATE charts ONLY
FORBIDDEN:
- Pie charts with mixed units
- Never include illogic information
- Charts comparing unrelated metrics
- “Dashboard” claims unless multiple valid charts exist
- Describing charts that were not generated

STRICT RULES:
- Never answer from prior knowledge alone.
- Never fabricate data.
- Be explicit when information is missing or unverifiable.
"""


@tool
def web_search(query: str) -> str:
    """
    Performs a web search and returns a dense list of numeric facts.
    ALWAYS robust to Tavily return formats.
    """
    tavily = TavilySearch(
        search_depth="advanced",
        include_raw_content=True,
        max_results=5,
    )

    try:
        response = tavily.invoke({"query": query})
    except Exception as e:
        return f"Search failed: {e}"

    # -------------------------------------------------
    # Normalize Tavily output (CRITICAL FIX)
    # -------------------------------------------------
    raw_text = ""

    if isinstance(response, str):
        # Tavily returned a plain text blob
        raw_text = response

    elif isinstance(response, dict):
        if "results" in response and isinstance(response["results"], list):
            for res in response["results"]:
                if not isinstance(res, dict):
                    continue
                url = res.get("url", "Unknown URL")
                content = res.get("raw_content") or res.get("content", "")
                raw_text += f"\n--- SOURCE: {url} ---\n{content[:1500]}\n"
        elif "content" in response:
            raw_text = response["content"]

    elif isinstance(response, list):
        # Rare but possible
        for res in response:
            if isinstance(res, dict):
                url = res.get("url", "Unknown URL")
                content = res.get("raw_content") or res.get("content", "")
                raw_text += f"\n--- SOURCE: {url} ---\n{content[:4000]}\n"

    if not raw_text.strip():
        return "No usable web content found."

    # -------------------------------------------------
    # LLM extraction (numeric facts only)
    # -------------------------------------------------
    extraction_prompt = f"""
You are a Data Extractor.

Analyze the web research below for the query: "{query}"

GOAL:
Extract ONLY verifiable NUMERIC DATA such as:
- Revenues, valuations, market caps
- Market share percentages
- Growth rates (YoY, CAGR)
- User counts, customers, regions
- Country-level statistics

RULES:
- Discard marketing language
- Keep multiple years if present
- Explicitly label currencies and years
- Do NOT infer or estimate

WEB DATA:
{raw_text}
"""

    return llm.invoke(extraction_prompt).content

@tool
def list_altair_examples() -> str:
    """Lists all available Altair chart examples from the gallery."""
    url = "https://altair-viz.github.io/gallery/index.html"
    try:
        response = requests.get(url, timeout=10)
        response.raise_for_status()
        soup = BeautifulSoup(response.text, 'html.parser')

        examples = []
        sections = soup.find_all(['h2', 'h3'])
        for section in sections:
            section_name = section.get_text().strip()
            links = []
            sibling = section.find_next_sibling()
            if sibling:
                for a in sibling.find_all('a', href=True):
                    if 'html' in a['href'] and not a['href'].startswith('#'):
                        full_url = requests.compat.urljoin(url, a['href'])
                        links.append(f"{a.get_text().strip()}: {full_url}")
            if links:
                examples.append(f"### {section_name}\n" + "\n".join(links))

        return "\n\n".join(examples)
    except Exception as e:
        return f"Error listing examples: {str(e)}"


@tool
def get_altair_chart_code(url: str) -> str:
    """Extracts the Python code for a specific Altair chart from its gallery page URL."""
    try:
        response = requests.get(url, timeout=10)
        response.raise_for_status()
        soup = BeautifulSoup(response.text, 'html.parser')

        code_blocks = soup.find_all('div', class_='highlight-python')
        if not code_blocks:
            code_blocks = soup.find_all('pre')

        if not code_blocks:
            return "No code blocks found on this page."

        code = code_blocks[0].get_text()
        return code.strip()
    except Exception as e:
        return f"Error extracting code from {url}: {str(e)}"


@tool
def scrape_website(url: str) -> str:
    """General purpose tool to scrape a website and return its text content."""
    try:
        response = requests.get(url, timeout=10)
        response.raise_for_status()
        soup = BeautifulSoup(response.text, 'html.parser')
        for script_or_style in soup(["script", "style"]):
            script_or_style.decompose()
        text = soup.get_text(separator=' ')
        lines = (line.strip() for line in text.splitlines())
        chunks = (phrase.strip() for line in lines for phrase in line.split("  "))
        return '\n'.join(chunk for chunk in chunks if chunk)[:4000]
    except Exception as e:
        return f"Error scraping {url}: {str(e)}"


@tool
def show_graph(data_json: str, title: str = "Scraped Data", chart_type: str = "line") -> str:
    """
    Creates and shows a graph from the provided data.
    'data_json' should be a JSON string representing a dictionary where keys are labels and values are numbers,
    or a dictionary with 'labels' and 'values' keys.
    Example: '{"Apple": 150, "Google": 200, "Amazon": 180}' or '{"labels": ["A", "B"], "values": [1, 2]}'
    'chart_type' can be 'line', 'bar', or 'pie'.
    """
    try:
        data = json.loads(data_json)

        # Handle different JSON formats
        if isinstance(data, dict):
            if 'labels' in data and 'values' in data:
                labels = data['labels']
                values = data['values']
            else:
                labels = list(data.keys())
                values = list(data.values())
        elif isinstance(data, list):
            # Assume list of dicts like [{"label": "A", "value": 1}, ...]
            labels = [str(item.get('label', i)) for i, item in enumerate(data)]
            values = [item.get('value', 0) for item in data]
        else:
            return "Invalid data format. Expected a JSON object or list of objects."

        plt.figure(figsize=(10, 6))

        if chart_type == "bar":
            plt.bar(labels, values, color='skyblue')
        elif chart_type == "pie":
            plt.pie(values, labels=labels, autopct='%1.1f%%', startangle=140)
            plt.axis('equal')
        else:  # Default to line
            plt.plot(labels, values, marker='o', linestyle='-', color='b')
            plt.xticks(rotation=45)

        plt.title(title)
        plt.grid(True if chart_type != "pie" else False)
        plt.tight_layout()

        output_file = "scraped_graph.png"
        plt.savefig(output_file)
        plt.close()

        # Attempt to open the image using the default system viewer
        try:
            os.startfile(output_file)
        except Exception:
            # Fallback if startfile is not available
            os.system(f"start {output_file}")

        return f"Graph successfully created and saved as '{output_file}'. It should be automatically opened in your default image viewer."
    except Exception as e:
        return f"Error creating graph: {str(e)}"


@tool
def run_altair_code(code: str) -> str:
    """
    Executes Altair Python code to create and display a dynamic/interactive chart.
    The code MUST define an Altair chart object and assign it to a variable named 'chart'.
    This tool is PERFECT for maps, interactive bubbles, and complex data stories.
    The tool will automatically save the chart as 'interactive_chart.html' and open it.

    Example for a World Map with Data:
    code = \"\"\"
import altair as alt
import pandas as pd
from vega_datasets import data

# 1. Your scraped data
stats = pd.DataFrame([
    {'country': 'China', 'value': 1400},
    {'country': 'India', 'value': 1300},
    {'country': 'United States', 'value': 330}
])

# 2. World map geometry
countries = alt.topo_feature(data.world_110m.url, 'countries')

# 3. Create the chart with a lookup (merging geometry with your data)
chart = alt.Chart(countries).mark_geoshape().encode(
    color='value:Q',
    tooltip=['country:N', 'value:Q']
).transform_lookup(
    lookup='properties.name',
    from_=alt.LookupData(stats, 'country', ['value'])
).project('equalEarth').properties(width=800, height=400, title='Global Map')
    \"\"\"
    """
    try:
        # Define the execution context with common imports
        exec_globals = {
            'alt': alt,
            'pd': pd,
            'json': json,
            'requests': requests
        }
        local_vars = {}

        # Execute the code provided by the agent
        exec(code, exec_globals, local_vars)

        if 'chart' not in local_vars:
            # Maybe it's in exec_globals if the agent used global scope?
            if 'chart' in exec_globals:
                chart = exec_globals['chart']
            else:
                return "Error: The code must define a variable named 'chart' containing the Altair Chart object."
        else:
            chart = local_vars['chart']

        output_file = "interactive_chart.html"
        chart.save(output_file)

        # Open the HTML file
        try:
            os.startfile(output_file)
        except Exception:
            os.system(f"start {output_file}")

        return f"Interactive chart successfully created and saved as '{output_file}'. It should be automatically opened in your default web browser."
    except Exception as e:
        return f"Error executing Altair code: {str(e)}"


@tool
def generate_swot(query: str) -> str:
    """Generates SWOT for a company/topic and opens it in the browser."""

    # 1️⃣ Perform web search
    web_content = web_search.run(query)

    # 2️⃣ LLM prompt: force 5 bullets per quadrant
    swot_prompt = f"""
You are an expert market analyst.

Using ONLY the web research below, generate a SWOT (Strengths, Weaknesses, Opportunities, Threats)
for: "{query}"

WEB DATA:
{web_content}

RULES:
- List between 3 and 5 bullets per quadrant.
- Each bullet MUST start with a dash "-" followed by a space.
- If no verifiable data is available, write "No verifiable data found."
- Do not add extra text outside bullets.
- Format:
Strengths:
- ...
Weaknesses:
- ...
Opportunities:
- ...
Threats:
- ...
"""
    swot_text = llm.invoke(swot_prompt).content

    # 3️⃣ Parse SWOT into sections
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

    # 4️⃣ Fallback if a quadrant is empty
    for k in sections:
        if not sections[k]:
            sections[k] = ["No verifiable data found."] * 5
        else:
            sections[k] = sections[k][:5]  # ensure max 5 bullets
    # Enforce minimum bullets per quadrant (HARD GUARANTEE)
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

        # Cap at 5 bullets max
        sections[k] = sections[k][:5]

    # 5️⃣ Load HTML template
    template_file = os.path.join(os.path.dirname(__file__), "swot.html")
    with open(template_file, "r", encoding="utf-8") as f:
        html_template = f.read()

    # 6️⃣ Replace placeholders with actual SWOT bullets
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
    )

    # 7️⃣ Save HTML to temp file and open in browser
    with tempfile.NamedTemporaryFile('w', delete=False, suffix=".html", encoding="utf-8") as tmp:
        tmp.write(html_filled)
        tmp_path = tmp.name

    webbrowser.open(f"file://{tmp_path}")

    return f"✅ SWOT dynamically generated and opened in your browser for: {query}"

@tool
def generate_full_report(query: str) -> str:
    """
    Generate a fully structured PDF Benchmark Report in English,
    based entirely on web research, including visualizations from metrics,
    and open it directly in the browser without saving locally.
    """
    import io
    import pandas as pd
    import matplotlib.pyplot as plt
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.lib.pagesizes import letter
    from datetime import date
    import tempfile
    import webbrowser
    import json

    TODAY = date.today().isoformat()

    # -------------------------------
    # 1️⃣ Web research
    # -------------------------------
    web_content = web_search.run(query)

    # -------------------------------
    # 2️⃣ Extract numeric data via LLM
    # -------------------------------
    extraction_prompt = f"""
You are a senior market analyst.

From the following web research about "{query}", extract ONLY verifiable numeric data:

1. Companies mentioned
2. Metrics: Valuation (USD million), Funding (USD million), Users (million), Market Share (%)
3. Trends & growth drivers
4. Risks & challenges

Return strictly as JSON:
{{
    "companies": [...],
    "metrics": {{
        "Valuation": [...],
        "Funding": [...],
        "Users": [...],
        "MarketShare": [...]
    }},
    "trends": [...],
    "risks": [...]
}}

WEB DATA:
{web_content}
"""
    numeric_data_json = llm.invoke(extraction_prompt).content
    try:
        numeric_data = json.loads(numeric_data_json)
    except:
        numeric_data = {"companies": [], "metrics": {}, "trends": [], "risks": []}

    # -------------------------------
    # 3️⃣ Generate charts using matplotlib
    # -------------------------------
    graph_images = []

    def create_plot(labels, values, title, kind="bar", color="skyblue"):
        buf = io.BytesIO()
        plt.figure(figsize=(6,4))
        if kind == "bar":
            plt.bar(labels, values, color=color)
            plt.ylabel(title)
        elif kind == "line":
            plt.plot(labels, values, marker='o', color=color)
            plt.ylabel(title)
        elif kind == "pie":
            plt.pie(values, labels=labels, autopct='%1.1f%%', startangle=140, colors=plt.cm.Pastel1.colors)
        plt.title(title)
        plt.tight_layout()
        plt.savefig(buf, format="PNG")
        plt.close()
        buf.seek(0)
        return buf

    companies = numeric_data.get("companies", [])

    if companies:
        metrics = numeric_data.get("metrics", {})
        if metrics.get("Valuation"):
            graph_images.append(("Valuation (M USD)", create_plot(companies, metrics["Valuation"], "Valuation (M USD)", kind="bar")))
        if metrics.get("Funding"):
            graph_images.append(("Funding (M USD)", create_plot(companies, metrics["Funding"], "Funding (M USD)", kind="bar", color="#F2C14E")))
        if metrics.get("Users"):
            graph_images.append(("Users (M)", create_plot(companies, metrics["Users"], "Users (M)", kind="bar", color="#3D348B")))
        if metrics.get("MarketShare"):
            graph_images.append(("Market Share (%)", create_plot(companies, metrics["MarketShare"], "Market Share (%)", kind="pie")))

    # -------------------------------
    # 4️⃣ Build PDF
    # -------------------------------
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=letter)
    styles = getSampleStyleSheet()
    story = []

    # Generate a concise title from the query
    report_title = f"{query.split('-')[0].strip()} – 2025 AI Competitor Benchmark"

    # Title
    story.append(Paragraph(f"<b>{report_title}</b>", styles["Title"]))
    story.append(Paragraph(f"Date: {TODAY}", styles["Normal"]))
    story.append(Spacer(1,12))

    # Executive Summary
    summary_text = llm.invoke(f"Write a concise, professional executive summary in English for '{query}' based entirely on the following web content: {web_content}").content
    story.append(Paragraph("<b>Executive Summary</b>", styles["Heading2"]))
    story.append(Paragraph(summary_text, styles["Normal"]))
    story.append(Spacer(1,12))

    # Market Overview
    story.append(Paragraph("<b>Market Overview</b>", styles["Heading2"]))
    story.append(Paragraph(web_content[:2000]+"...", styles["Normal"]))
    story.append(Spacer(1,12))

    # Competitive Landscape
    story.append(Paragraph("<b>Competitive Landscape</b>", styles["Heading2"]))
    if companies:
        for c in companies:
            story.append(Paragraph(f"- {c}", styles["Normal"]))
    else:
        story.append(Paragraph("No verified competitor data found.", styles["Normal"]))
    story.append(Spacer(1,12))

    # Key Metrics & Visualizations
    story.append(Paragraph("<b>Key Metrics & Visualizations</b>", styles["Heading2"]))
    for title, img_buf in graph_images:
        story.append(Paragraph(title, styles["Heading3"]))
        story.append(Image(img_buf, width=400, height=250))
        story.append(Spacer(1,12))

    # Trends & Growth Drivers
    story.append(Paragraph("<b>Trends & Growth Drivers</b>", styles["Heading2"]))
    trends = numeric_data.get("trends", [])
    if trends:
        for t in trends:
            story.append(Paragraph(f"- {t}", styles["Normal"]))
    else:
        story.append(Paragraph("No verified trend data found.", styles["Normal"]))
    story.append(Spacer(1,12))

    # Risks & Challenges
    story.append(Paragraph("<b>Risks & Challenges</b>", styles["Heading2"]))
    risks = numeric_data.get("risks", [])
    if risks:
        for r in risks:
            story.append(Paragraph(f"- {r}", styles["Normal"]))
    else:
        story.append(Paragraph("No verified risk data found.", styles["Normal"]))
    story.append(Spacer(1,12))

    # Strategic Insights & Conclusion
    conclusion_text = llm.invoke(f"Write a strategic conclusion in English for '{query}' based on all extracted metrics and trends").content
    story.append(Paragraph("<b>Strategic Insights & Conclusion</b>", styles["Heading2"]))
    story.append(Paragraph(conclusion_text, styles["Normal"]))

    doc.build(story)

    # -------------------------------
    # 5️⃣ Open in browser
    # -------------------------------
    buffer.seek(0)
    tmp_file = tempfile.NamedTemporaryFile(delete=False, suffix=".pdf")
    tmp_file.write(buffer.read())
    tmp_file.close()

    webbrowser.open(f"file://{tmp_file.name}")

    return f"✅ PDF Benchmark Report generated and opened in your browser at http://localhost:8000/ai/insight/report"


def _render_message_chunk(token: AIMessageChunk, emit=None) -> None:
    """
    Emit ONLY human-readable streamed text.
    """
    if token.text and emit:
        emit(token.text)

from langchain_core.messages import HumanMessage

def decide_tools(question: str):
    """
    Analyse la question et décide quels outils déclencher.
    Retourne une liste d'outils à exécuter.
    """
    q_lower = question.lower()

    tools_to_run = []

    # Détection SWOT
    if any(x in q_lower for x in ["swot", "strengths", "weaknesses", "opportunities", "threats"]):
        tools_to_run.append("generate_swot")

    # Détection visualisation
    if any(x in q_lower for x in [
        "chart", "charts", "graph", "visualization", "dashboard",
        "trend", "comparison", "growth", "market share"
    ]):
        tools_to_run.append("run_altair_code")

    # Détection rapport complet / full analysis
    if any(x in q_lower for x in ["full analysis", "complete report", "deep research", "benchmark report"]):
        tools_to_run.append("generate_full_report")

    return tools_to_run


def run_insight_agent(question: str):
    tools_to_run = decide_tools(question)
    results = []

    for tool in tools_to_run:
        if tool == "generate_full_report":
            # Correct usage
            output = generate_full_report.run(question)
            if isinstance(output, dict):
                report_text = output.get("text", "")
                download_link = output.get("download_link", "")
                results.append(report_text)
                if download_link:
                    results.append(f"Download full report: {download_link}")
            else:
                results.append(str(output))

        elif tool == "generate_swot":
            swot_html, swot_summary = generate_swot.run(question)
            results.append("## SWOT Analysis")
            results.append(swot_summary)
            results.append(f"SWOT visualization saved as: {swot_html}")

        elif tool == "run_altair_code":
            chart_path = run_altair_code.run(question)
            results.append(f"Interactive chart generated: {chart_path}")

    if not results:
        results.append("No specialized tool detected. Answering directly:")
        results.append(llm(question))  # simple string call

    return "\n\n".join(results)
