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
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image, PageBreak, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.lib.enums import TA_LEFT, TA_CENTER, TA_JUSTIFY
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from io import BytesIO
import matplotlib.pyplot as plt
import pandas as pd
import json
from datetime import date
import os
import webbrowser
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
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

from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import inch
from io import BytesIO


@tool
def generate_full_report(user_query: str) -> str:
    """
    Generates a comprehensive PDF report with interactive charts.
    Uses web research and existing visualization tools.
    """

    # ===================== 1️⃣ TITLE & MARKET CONTEXT =====================
    title_prompt = f"Convert this to a professional report title (max 10 words): {user_query}"
    report_title = llm.invoke(title_prompt).content.strip()

    market_prompt = f"Extract ONLY the market name from: {user_query} (e.g., 'AI assistants', 'cloud storage')"
    market_name = llm.invoke(market_prompt).content.strip()

    # ===================== 2️⃣ SEARCH PLANNING =====================
    planning_prompt = f"""
Generate 15-20 specific search queries for: {market_name}

Include queries about:
- Market size, growth rates, projections (2024-2027)
- Top 10+ competitors with funding, revenue, valuation
- Regional distribution and market share
- Technology trends and innovations

Return JSON: {{"search_queries": ["query1", "query2", ...]}}
"""
    try:
        plan = json.loads(llm.invoke(planning_prompt).content)
        search_queries = plan["search_queries"]
    except:
        search_queries = [
            f"{market_name} market size 2024",
            f"top {market_name} companies revenue funding",
            f"{market_name} competitive landscape",
            user_query
        ]

    # ===================== 3️⃣ WEB RESEARCH =====================
    tavily = TavilySearch(search_depth="advanced", include_raw_content=True, max_results=20)
    raw_web_texts = []

    print(f"🔍 Researching: {market_name}")
    for i, query in enumerate(search_queries[:15], 1):
        try:
            print(f"  [{i}/15] {query}")
            result = tavily.invoke({"query": query})
            if isinstance(result, dict) and "results" in result:
                for res in result["results"]:
                    if res.get("raw_content"):
                        raw_web_texts.append(res["raw_content"])
        except Exception as e:
            print(f"  ⚠️ {e}")

    web_corpus = "\n\n".join(raw_web_texts)[:100000]
    if not web_corpus.strip():
        return f"❌ No data found for '{market_name}'"

    # ===================== 4️⃣ DATA EXTRACTION =====================
    extraction_prompt = f"""
Extract ALL numeric data. Return JSON:
{{
  "companies": [{{"name": "...", "funding_usd": number, "revenue_usd": number, "valuation_usd": number, "market_share_percent": number}}],
  "market_metrics": {{"total_market_size_usd": number, "growth_rate_percent": number, "projected_size_2025": number, "projected_size_2026": number, "projected_size_2027": number}},
  "timeline_data": [{{"year": number, "value": number}}],
  "regional_breakdown": [{{"region": "...", "market_size_usd": number}}],
  "key_facts": ["..."]
}}

Extract EVERYTHING. If company ranked #1, estimate 25% market share. TEXT: {web_corpus}
"""
    try:
        extracted = json.loads(llm.invoke(extraction_prompt).content)
    except:
        extracted = {"companies": [], "market_metrics": {}, "timeline_data": [], "regional_breakdown": [],
                     "key_facts": []}

    # ===================== 5️⃣ GENERATE ANALYSIS =====================
    analysis_prompt = f"""
Write detailed report with ** for headers:

**Executive Summary** (3-4 paragraphs with numbers)
**Market Overview** (4-5 paragraphs with market size, growth, regional data)
**Competitive Analysis** (5-6 paragraphs analyzing ALL companies)
**Key Players** (3-4 paragraphs PER company)
**Market Trends** (4-5 paragraphs with 2025-2027 outlook)
**Recommendations** (10-15 bullet points with data)

Use SPECIFIC NUMBERS everywhere. Data: {json.dumps(extracted, indent=2)}
"""
    analysis_text = llm.invoke(analysis_prompt).content

    # ===================== 6️⃣ GENERATE CHARTS USING EXISTING TOOL =====================
    chart_files = []
    companies = extracted.get("companies", [])

    # Chart 1: Funding
    funding_data = [{"name": c["name"], "funding": c.get("funding_usd", 0) / 1e6} for c in companies if
                    c.get("funding_usd")]
    if len(funding_data) >= 2:
        chart_code = f"""
import altair as alt
import pandas as pd
data = pd.DataFrame({funding_data})
chart = alt.Chart(data).mark_bar().encode(
    x=alt.X('funding:Q', title='Funding (M USD)'),
    y=alt.Y('name:N', sort='-x'),
    color=alt.Color('funding:Q', scale=alt.Scale(scheme='viridis')),
    tooltip=['name', alt.Tooltip('funding:Q', format=',.0f')]
).properties(width=800, height=400, title='Company Funding Comparison').interactive()
"""
        result = run_altair_code.invoke(chart_code)
        if "successfully" in result.lower():
            chart_files.append(('Funding Comparison', 'interactive_chart.html'))
            os.rename('interactive_chart.html', 'chart_1_funding.html')

    # Chart 2: Revenue
    revenue_data = [{"name": c["name"], "revenue": c.get("revenue_usd", 0) / 1e6} for c in companies if
                    c.get("revenue_usd")]
    if len(revenue_data) >= 2:
        chart_code = f"""
import altair as alt
import pandas as pd
data = pd.DataFrame({revenue_data})
chart = alt.Chart(data).mark_bar().encode(
    x=alt.X('revenue:Q', title='Revenue (M USD)'),
    y=alt.Y('name:N', sort='-x'),
    color=alt.Color('revenue:Q', scale=alt.Scale(scheme='plasma')),
    tooltip=['name', alt.Tooltip('revenue:Q', format=',.0f')]
).properties(width=800, height=400, title='Company Revenue Comparison').interactive()
"""
        result = run_altair_code.invoke(chart_code)
        if "successfully" in result.lower():
            chart_files.append(('Revenue Comparison', 'interactive_chart.html'))
            os.rename('interactive_chart.html', 'chart_2_revenue.html')

    # Chart 3: Market Share
    share_data = [{"name": c["name"], "share": c.get("market_share_percent", 0)} for c in companies if
                  c.get("market_share_percent")]
    if len(share_data) >= 2:
        chart_code = f"""
import altair as alt
import pandas as pd
data = pd.DataFrame({share_data})
chart = alt.Chart(data).mark_arc().encode(
    theta='share:Q',
    color=alt.Color('name:N', scale=alt.Scale(scheme='category20')),
    tooltip=['name', alt.Tooltip('share:Q', format='.1f')]
).properties(width=500, height=400, title='Market Share Distribution').interactive()
"""
        result = run_altair_code.invoke(chart_code)
        if "successfully" in result.lower():
            chart_files.append(('Market Share', 'interactive_chart.html'))
            os.rename('interactive_chart.html', 'chart_3_market_share.html')

    # Chart 4: Timeline
    timeline = extracted.get("timeline_data", [])
    if len(timeline) >= 2:
        timeline_data = [{"year": t["year"], "value": t.get("value", 0)} for t in
                         sorted(timeline, key=lambda x: x["year"])]
        chart_code = f"""
import altair as alt
import pandas as pd
data = pd.DataFrame({timeline_data})
chart = alt.Chart(data).mark_line(point=True).encode(
    x='year:O', y=alt.Y('value:Q', title='Market Size'),
    tooltip=['year', alt.Tooltip('value:Q', format=',.0f')]
).properties(width=800, height=400, title='Market Evolution Over Time').interactive()
"""
        result = run_altair_code.invoke(chart_code)
        if "successfully" in result.lower():
            chart_files.append(('Market Evolution', 'interactive_chart.html'))
            os.rename('interactive_chart.html', 'chart_4_timeline.html')

    # Chart 5: Regional
    regional = extracted.get("regional_breakdown", [])
    if len(regional) >= 2:
        regional_data = [{"region": r["region"], "size": r.get("market_size_usd", 0) / 1e6} for r in regional]
        chart_code = f"""
import altair as alt
import pandas as pd
data = pd.DataFrame({regional_data})
chart = alt.Chart(data).mark_bar().encode(
    x=alt.X('size:Q', title='Market Size (M USD)'),
    y=alt.Y('region:N', sort='-x'),
    color=alt.Color('size:Q', scale=alt.Scale(scheme='viridis')),
    tooltip=['region', alt.Tooltip('size:Q', format=',.0f')]
).properties(width=800, height=400, title='Regional Market Distribution').interactive()
"""
        result = run_altair_code.invoke(chart_code)
        if "successfully" in result.lower():
            chart_files.append(('Regional Analysis', 'interactive_chart.html'))
            os.rename('interactive_chart.html', 'chart_5_regional.html')

    print(f"✅ Generated {len(chart_files)} charts")

    # ===================== 7️⃣ CREATE PDF =====================
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle('Title', parent=styles['Title'], fontSize=24, textColor=colors.HexColor('#1a237e'),
                                 alignment=TA_CENTER, spaceAfter=30)
    h1_style = ParagraphStyle('H1', parent=styles['Heading1'], fontSize=16, textColor=colors.HexColor('#2E86AB'),
                              spaceAfter=12, spaceBefore=20, backColor=colors.HexColor('#E3F2FD'), borderPadding=6)
    body_style = ParagraphStyle('Body', parent=styles['BodyText'], fontSize=10, alignment=TA_JUSTIFY, spaceAfter=10)

    pdf_path = "generated_report.pdf"
    doc = SimpleDocTemplate(pdf_path, pagesize=letter, topMargin=0.75 * inch, bottomMargin=0.75 * inch)
    story = []

    # Cover
    story.append(Spacer(1, 2 * inch))
    story.append(Paragraph(report_title, title_style))
    story.append(Spacer(1, 0.5 * inch))
    story.append(Paragraph(f"Report Date: {TODAY}", body_style))
    story.append(PageBreak())

    # Content
    sections = analysis_text.split("**")
    for i, section in enumerate(sections):
        section = section.strip()
        if not section: continue
        if i % 2 == 1:
            story.append(Paragraph(section, h1_style))
        else:
            for para in section.split('\n\n'):
                if para.strip():
                    story.append(Paragraph(para.strip(), body_style))

    # Charts
    if chart_files:
        story.append(PageBreak())
        story.append(Paragraph("Interactive Visualizations", h1_style))
        story.append(Paragraph(f"{len(chart_files)} interactive charts generated:", body_style))
        for name, _ in chart_files:
            story.append(Paragraph(f"• {name}", body_style))

    # Key Facts
    if extracted.get("key_facts"):
        story.append(PageBreak())
        story.append(Paragraph("Key Facts", h1_style))
        for fact in extracted["key_facts"][:15]:
            story.append(Paragraph(f"• {fact}", body_style))

    doc.build(story)

    # Open files
    webbrowser.open(f"file:///{os.path.abspath(pdf_path)}")
    if chart_files:
        webbrowser.open(f"file:///{os.path.abspath('chart_1_funding.html')}")

    return f"""
✅ **REPORT GENERATED!**

📊 **Statistics:**
- Companies: {len(companies)}
- Charts: {len(chart_files)}
- Facts: {len(extracted.get('key_facts', []))}

📂 **Files:**
- PDF: generated_report.pdf
- Charts: {', '.join([f[1].replace('interactive_chart.html', f'chart_{i + 1}_{f[0].lower().replace(" ", "_")}.html') for i, f in enumerate(chart_files)])}

The report has been opened in your browser!
"""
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

from ai.src.agents.insight_agent.streaming import streaming

def run_insight_agent(question: str,emit=None):
    """
    Runs the Insight Agent fully autonomously.
    The agent decides which tools to trigger and executes them.
    Streaming is handled internally by streaming.py.
    """
    messages = [{"role": "user", "content": question}]
    # Streaming handles tool selection, execution, and incremental output
    return streaming(agent=agent, messages=messages)
