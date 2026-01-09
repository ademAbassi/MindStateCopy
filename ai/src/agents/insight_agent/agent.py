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
#llm = ChatOpenAI(
#        model="gpt-4o",
#       temperature=0.0,
#       streaming=True,
#       openai_api_key=os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT"),
#      max_tokens=2000,
#       timeout=30   )

llm = ChatGroq(
    model="openai/gpt-oss-120b",
    temperature=0,
    max_tokens=None,
    timeout=None,
    max_retries=2,
    api_key= os.getenv("GROQ_API_KEY")
)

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
def generate_full_report(user_query: str) -> dict:
    """
    Autonomous, robust market & competitive benchmark report generator.
    Single-tool, production-safe, never empty.
    """

    # =====================================================
    # 1️⃣ PLANNING — QUERY → TITLE + SEARCH QUESTIONS
    # =====================================================

    planning_prompt = f"""
You are a senior market research planner.

From the USER QUERY below, generate:
1. A professional report title
2. 4–6 web search questions
3. The target market or industry

USER QUERY:
{user_query}

RETURN STRICT JSON:
{{
  "report_title": "string",
  "industry": "string",
  "search_questions": ["string", "..."]
}}
"""

    plan = json.loads(llm.invoke(planning_prompt).content)

    report_title = plan.get("report_title", f"Market & Competitive Benchmark Report – {TODAY}")
    search_questions = plan.get("search_questions", [user_query])

    # =====================================================
    # 2️⃣ WEB SEARCH — TAVILY (CORRECT API)
    # =====================================================

    tavily = TavilySearch(
        search_depth="advanced",
        include_raw_content=True,
        max_results=15
    )

    web_text_chunks = []

    for q in search_questions:
        try:
            response = tavily.invoke({"query": q})
        except Exception as e:
            log.error(f"Tavily error for '{q}': {e}")
            continue

        # --- Normalize Tavily output ---
        if isinstance(response, dict) and "results" in response:
            for res in response["results"]:
                if isinstance(res, dict):
                    content = res.get("raw_content") or res.get("content")
                    if content:
                        web_text_chunks.append(content)

        elif isinstance(response, list):
            for res in response:
                if isinstance(res, dict):
                    content = res.get("raw_content") or res.get("content")
                    if content:
                        web_text_chunks.append(content)

        elif isinstance(response, str):
            web_text_chunks.append(response)

    web_text = "\n\n".join(web_text_chunks).strip()[:120000]

    if not web_text:
        web_text = "Limited publicly available web data was found for this query."

    # =====================================================
    # 3️⃣ FACTUAL EXTRACTION — GUARANTEED NON-EMPTY
    # =====================================================

    extraction_prompt = f"""
You are a factual market intelligence extraction engine.

TASK:
Extract ALL factual and numeric information from the web data.

RULES:
- Identify companies automatically
- Extract ANY numeric metrics mentioned
- NEVER say "no data"
- NEVER analyze or summarize
- Keep partial values
- Return strict JSON only

FORMAT:
{{
  "companies": [
    {{
      "name": "string",
      "metrics": {{
        "valuation_usd": number|string|null,
        "funding_usd": number|string|null,
        "revenue_usd": number|string|null,
        "users_millions": number|string|null,
        "market_share_percent": number|string|null
      }}
    }}
  ],
  "facts": ["verbatim fact"]
}}

WEB DATA:
{web_text}
"""

    extracted = json.loads(llm.invoke(extraction_prompt).content)

    if not extracted.get("companies"):
        extracted["companies"] = [{
            "name": "Market Overview",
            "metrics": {
                "valuation_usd": None,
                "funding_usd": None,
                "revenue_usd": None,
                "users_millions": None,
                "market_share_percent": None
            }
        }]

    # =====================================================
    # 4️⃣ ANALYSIS & REPORT WRITING
    # =====================================================

    analysis_prompt = f"""
You are a senior strategy consultant.

Using ONLY the extracted data, write:
- Executive Summary
- Market Overview
- Competitive Landscape
- Strategic Insights

RULES:
- Do not invent data
- Base reasoning strictly on facts
- If metrics are partial, provide qualitative insights

DATA:
{json.dumps(extracted, indent=2)}
"""

    analysis_text = llm.invoke(analysis_prompt).content

    # =====================================================
    # 5️⃣ GRAPH GENERATION (SAFE)
    # =====================================================

    chart_rows = []

    for c in extracted.get("companies", []):
        m = c.get("metrics", {})
        chart_rows.append({
            "Company": c.get("name"),
            "Funding": parse_number(m.get("funding_usd")),
            "Valuation": parse_number(m.get("valuation_usd"))
        })

    df = pd.DataFrame(chart_rows).dropna(how="all", subset=["Funding", "Valuation"])

    charts = {}
    if len(df) >= 2:
        charts["funding_chart"] = (
            alt.Chart(df)
            .mark_bar()
            .encode(x="Company:N", y="Funding:Q")
            .properties(title="Funding Comparison")
            .to_dict()
        )

        charts["valuation_chart"] = (
            alt.Chart(df)
            .mark_bar()
            .encode(x="Company:N", y="Valuation:Q")
            .properties(title="Valuation Comparison")
            .to_dict()
        )

    # =====================================================
    # 6️⃣ FINAL OUTPUT
    # =====================================================

    return {
        "title": report_title,
        "date": TODAY,
        "query": user_query,
        "analysis": analysis_text,
        "companies": extracted.get("companies", []),
        "facts": extracted.get("facts", []),
        "charts": charts
    }

def parse_number(value):
    try:
        return float(str(value).replace(",", "").replace("$", ""))
    except:
        return None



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

# Après tous les @tool, avant create_agent
tools = [
    web_search,
    list_altair_examples,
    get_altair_chart_code,
    scrape_website,
    show_graph,
    run_altair_code,
    generate_swot,
    generate_full_report
]

agent = create_agent(
    model=llm,
    tools=tools,
    system_prompt=SYSTEM_PROMPT,
)


def run_insight_agent(question: str, emit=None):
    """
    Runs the Insight Agent with optional streaming callback.
    If 'emit' is provided, returns None (streaming handled by generator).
    Otherwise, returns the complete result as string.
    """

    # MODE STREAMING : déléguer au generator
    if emit:
        # Le streaming sera géré par streaming() dans l'endpoint
        return None

    # MODE NON-STREAMING : exécution complète
    tools_to_run = decide_tools(question)
    results = []

    for tool in tools_to_run:
        if tool == "generate_full_report":
            output = generate_full_report.run(question)
            if isinstance(output, dict):
                report_text = output.get("analysis", "")
                results.append(report_text)
            else:
                results.append(str(output))

        elif tool == "generate_swot":
            swot_result = generate_swot.run(question)
            results.append(swot_result)

        elif tool == "run_altair_code":
            chart_path = run_altair_code.run(question)
            results.append(f"Interactive chart generated: {chart_path}")

    if not results:
        # Utiliser l'agent LangChain directement
        response = agent.invoke({"messages": [{"role": "user", "content": question}]})
        # Extraire le contenu de la réponse
        if hasattr(response, "messages") and response.messages:
            last_msg = response.messages[-1]
            if hasattr(last_msg, "content"):
                results.append(last_msg.content)
        else:
            results.append(str(response))

    return "\n\n".join(results)