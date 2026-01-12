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
    Generates a comprehensive, professional PDF report with:
    - Deep web research
    - Professional formatting with colors
    - Bold, colored section headers
    - Multiple charts and visualizations
    - Detailed analysis
    - Tables and comparisons
    """

    # ===================== 1️⃣ TITLE REFORMULATION =====================
    title_prompt = f"""
Convert this user query into a professional report title (max 10 words):
Query: {user_query}

Return ONLY the title, nothing else.
"""
    report_title = llm.invoke(title_prompt).content.strip()

    # ===================== 2️⃣ ENHANCED SEARCH PLANNING =====================
    planning_prompt = f"""
    You are a senior research analyst.

    From the query below, generate 15-20 precise, diverse web search questions covering:

    FINANCIAL METRICS:
    - Market size and growth rates (with years and percentages)
    - Revenue data for top 10+ competitors
    - Funding rounds, valuations, and investment trends
    - Profitability metrics and margins
    - Historical financial performance (3-5 years)

    COMPETITIVE INTELLIGENCE:
    - Top 10-15 competitors with specific metrics
    - Market share distribution
    - Competitive advantages and differentiators
    - Recent strategic moves and acquisitions
    - Pricing strategies and business models

    MARKET DYNAMICS:
    - Year-over-year growth data (multiple years)
    - Regional distribution and geographic presence
    - Customer base and user statistics
    - Market trends and forecasts (2024-2028)
    - Technology stack and innovation

    STRATEGIC ANALYSIS:
    - Strategic partnerships and alliances
    - Product offerings and roadmaps
    - Customer segments and use cases
    - Barriers to entry and exit
    - Regulatory environment

    QUERY:
    {user_query}

    Return JSON ONLY:
    {{
      "search_queries": ["...", "..."]
    }}
    """
    try:
        plan = json.loads(llm.invoke(planning_prompt).content)
        search_queries = plan["search_queries"]
    except Exception:
        search_queries = [user_query] * 3

    # ===================== 3️⃣ DEEP WEB SEARCH =====================
    tavily = TavilySearch(
        search_depth="advanced",
        include_raw_content=True,
        max_results=15  # Increased for more data
    )

    raw_web_texts = []

    for q in search_queries:
        try:
            r = tavily.invoke({"query": q})
            if isinstance(r, dict) and "results" in r:
                for res in r["results"]:
                    if res.get("raw_content"):
                        raw_web_texts.append(res["raw_content"])
        except Exception:
            pass

    web_corpus = "\n\n".join(raw_web_texts)[:120000]  # Increased limit

    if not web_corpus.strip():
        return "❌ No reliable public data was found for this query."

    # ===================== 4️⃣ ENHANCED STRUCTURED EXTRACTION =====================
    extraction_prompt = f"""
    Extract ALL verifiable numeric information from the text below.
    Be EXTREMELY thorough - extract every number, percentage, date, and metric.

    Return JSON in this exact format:

    {{
      "companies": [
        {{
          "name": "...",
          "funding_usd": number | null,
          "valuation_usd": number | null,
          "revenue_usd": number | null,
          "revenue_year": number | null,
          "market_share_percent": number | null,
          "year_founded": number | null,
          "employee_count": number | null,
          "growth_rate_percent": number | null,
          "customers_count": number | null,
          "headquarters": "..." | null,
          "key_products": ["..."],
          "competitive_advantage": "..." | null,
          "recent_funding_round": "..." | null
        }}
      ],
      "market_metrics": {{
        "total_market_size_usd": number | null,
        "growth_rate_percent": number | null,
        "year": number | null,
        "projected_size_2025": number | null,
        "projected_size_2026": number | null,
        "projected_size_2027": number | null,
        "cagr_percent": number | null
      }},
      "key_facts": ["..."],
      "numeric_insights": [
        {{"label": "...", "value": number, "unit": "...", "year": number | null}}
      ],
      "comparison_data": [
        {{
          "metric": "...",
          "companies": [{{"name": "...", "value": number, "year": number | null}}]
        }}
      ],
      "timeline_data": [
        {{"year": number, "event": "...", "value": number | null, "metric": "..."}}
      ],
      "regional_breakdown": [
        {{"region": "...", "market_size_usd": number | null, "growth_rate": number | null}}
      ],
      "industry_trends": ["..."],
      "strategic_insights": ["..."]
    }}

    Extract EVERYTHING. Do not skip any numbers.

    TEXT:
    {web_corpus}
    """
    try:
        extracted = json.loads(llm.invoke(extraction_prompt).content)
    except Exception:
        extracted = {
            "companies": [],
            "key_facts": [],
            "numeric_insights": [],
            "market_metrics": {},
            "timeline_data": [],
            "comparison_data": [],
            "regional_breakdown": [],
            "industry_trends": [],
            "strategic_insights": []
        }

    # ===================== 5️⃣ ULTRA-DETAILED ANALYTICAL REPORT =====================
    analysis_prompt = f"""
    Write an ULTRA-COMPREHENSIVE, HIGHLY DETAILED professional benchmark report based ONLY on the data below.

    Each section should be 5-8 PARAGRAPHS with extensive data points, analysis, and insights.

    Structure:

    **Executive Summary**
    - Comprehensive market overview with ALL available numbers
    - Detailed overview of top 8-10 competitors with ALL metrics
    - Deep analysis of market trends and dynamics
    - Critical insights backed by specific data
    - Strategic recommendations with justifications
    - Risk assessment and opportunities
    (Minimum 6 paragraphs with extensive detail)

    **Market Overview & Dynamics**
    - Total addressable market (TAM) with multiple data sources
    - Historical growth trends (multiple years with specific percentages)
    - Detailed regional breakdown with ALL geographic data
    - Market maturity analysis and stage assessment
    - Market drivers and inhibitors with data
    - Projected growth scenarios (2025-2027) with numbers
    - Comparative analysis with adjacent markets
    (Minimum 7 paragraphs with extensive analysis)

    **Competitive Landscape Analysis**
    - Comprehensive analysis of ALL competitors found (8-15 companies)
    - Detailed comparison: funding, valuation, revenue, market share
    - Competitive positioning matrix with strategic groups
    - Technology and product differentiation analysis
    - Business model comparison and analysis
    - Competitive advantages and moats for each player
    - Market concentration and fragmentation analysis
    (Minimum 8 paragraphs with deep competitive intelligence)

    **Detailed Key Players Analysis**
    For EACH major competitor (ALL companies with data):
    - Complete company profile with founding story
    - Comprehensive financial metrics (ALL available data)
    - Market position and strategic positioning
    - Detailed product/service portfolio analysis
    - Technology stack and innovation approach
    - Customer base and market segments
    - Growth trajectory and historical performance
    - Strengths, weaknesses, opportunities, threats
    - Recent developments, partnerships, acquisitions
    - Future outlook and strategic direction
    (Minimum 5-7 paragraphs PER company)

    **Financial Benchmarks & Metrics**
    - Comprehensive funding comparison across ALL competitors
    - Revenue analysis and multiples for ALL companies
    - Valuation trends and analysis (with comparisons)
    - Profitability metrics where available
    - Investment patterns and investor analysis
    - Financial health indicators
    - Revenue growth rates and trajectories
    - Burn rate and runway analysis where applicable
    (Minimum 6 paragraphs with extensive financial analysis)

    **Strategic Insights & Recommendations**
    - 15-20 detailed, actionable bullet points
    - Each backed by multiple specific data points
    - Include numbers, percentages, year-over-year comparisons
    - Strategic implications for each insight
    - Prioritized by impact and feasibility
    - Risk assessment for each recommendation

    **Market Trends & Future Outlook**
    - Comprehensive analysis of emerging patterns (with data)
    - Technology trends and innovation analysis
    - Customer behavior and preference shifts
    - Regulatory and policy impacts
    - Growth opportunities with market sizing
    - Potential risks and mitigation strategies
    - Scenario analysis (bullish, base, bearish)
    - Future outlook (2025-2027) with detailed projections
    (Minimum 7 paragraphs with forward-looking analysis)

    **Regional & Geographic Analysis**
    - Detailed breakdown by region (with ALL data)
    - Growth rates and market penetration by geography
    - Competitive dynamics in each region
    - Regional opportunities and challenges
    - Cross-regional comparisons and insights
    (Minimum 5 paragraphs if data available)

    **Technology & Innovation Analysis**
    - Technology stack comparison across competitors
    - Innovation approaches and R&D investment
    - Patent analysis and IP positioning
    - Emerging technologies and their impact
    - Technology adoption trends
    (Minimum 4 paragraphs if data available)

    **Conclusion & Strategic Recommendations**
    - Comprehensive summary of ALL key findings
    - Prioritized strategic recommendations (8-12 items)
    - Implementation roadmap suggestions
    - Success metrics and KPIs
    - Risk mitigation strategies
    - Future predictions with confidence levels
    (Minimum 6 paragraphs with actionable conclusions)

    CRITICAL RULES:
    - Use SPECIFIC NUMBERS, PERCENTAGES, and DATA in EVERY paragraph
    - NO generic statements - everything must be data-driven
    - Include year references for ALL metrics
    - Compare and contrast extensively
    - Provide context and analysis, not just data
    - Each section should tell a complete story

    DATA:
    {json.dumps(extracted, indent=2)}
    """
    analysis_text = llm.invoke(analysis_prompt).content

    # ===================== 6️⃣ CUSTOM STYLES FOR PDF =====================
    styles = getSampleStyleSheet()

    # Custom Title Style
    title_style = ParagraphStyle(
        'CustomTitle',
        parent=styles['Title'],
        fontSize=28,
        textColor=colors.HexColor('#1a237e'),  # Dark blue
        spaceAfter=30,
        alignment=TA_CENTER,
        fontName='Helvetica-Bold'
    )

    # Custom Heading 1 Style
    heading1_style = ParagraphStyle(
        'CustomHeading1',
        parent=styles['Heading1'],
        fontSize=18,
        textColor=colors.HexColor('#2E86AB'),  # Blue
        spaceAfter=16,
        spaceBefore=24,
        fontName='Helvetica-Bold',
        borderWidth=2,
        borderColor=colors.HexColor('#2E86AB'),
        borderPadding=8,
        backColor=colors.HexColor('#E3F2FD')  # Light blue background
    )

    # Custom Heading 2 Style
    heading2_style = ParagraphStyle(
        'CustomHeading2',
        parent=styles['Heading2'],
        fontSize=14,
        textColor=colors.HexColor('#A23B72'),  # Purple
        spaceAfter=12,
        spaceBefore=16,
        fontName='Helvetica-Bold',
        leftIndent=10
    )

    # Custom Body Style
    body_style = ParagraphStyle(
        'CustomBody',
        parent=styles['BodyText'],
        fontSize=11,
        alignment=TA_JUSTIFY,
        spaceAfter=12,
        leading=16
    )

    # Custom Bullet Style
    bullet_style = ParagraphStyle(
        'CustomBullet',
        parent=styles['BodyText'],
        fontSize=10,
        leftIndent=20,
        bulletIndent=10,
        spaceAfter=8
    )

    # ===================== 7️⃣ COMPREHENSIVE CHART GENERATION =====================
    chart_images = []

    # Chart 1: Company Financial Comparison (Multiple Metrics)
    companies_data = extracted.get("companies", [])
    if companies_data:
        # Funding Comparison
        funding_data = [(c["name"], c.get("funding_usd", 0) / 1_000_000)
                        for c in companies_data if c.get("funding_usd")]
        if funding_data and len(funding_data) >= 2:
            img_buffer = BytesIO()
            fig, ax = plt.subplots(figsize=(12, 7))
            names, values = zip(*sorted(funding_data, key=lambda x: x[1], reverse=True))
            colors_bar = plt.cm.viridis(range(len(names)))
            bars = ax.barh(names, values, color=colors_bar)
            ax.set_xlabel('Funding (Millions USD)', fontsize=13, fontweight='bold')
            ax.set_title('Total Funding Comparison', fontsize=16, fontweight='bold', pad=20)
            ax.grid(axis='x', alpha=0.3, linestyle='--')
            for i, bar in enumerate(bars):
                width = bar.get_width()
                ax.text(width, bar.get_y() + bar.get_height() / 2,
                        f'${width:,.0f}M', ha='left', va='center', fontsize=10, fontweight='bold')
            plt.tight_layout()
            plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
            plt.close()
            img_buffer.seek(0)
            chart_images.append(("Funding Comparison", img_buffer))

        # Valuation Comparison
        valuation_data = [(c["name"], c.get("valuation_usd", 0) / 1_000_000)
                          for c in companies_data if c.get("valuation_usd")]
        if valuation_data and len(valuation_data) >= 2:
            img_buffer = BytesIO()
            fig, ax = plt.subplots(figsize=(12, 7))
            names, values = zip(*sorted(valuation_data, key=lambda x: x[1], reverse=True))
            colors_bar = plt.cm.plasma(range(len(names)))
            bars = ax.bar(range(len(names)), values, color=colors_bar, edgecolor='black', linewidth=1.5)
            ax.set_xticks(range(len(names)))
            ax.set_xticklabels(names, rotation=45, ha='right')
            ax.set_ylabel('Valuation (Millions USD)', fontsize=13, fontweight='bold')
            ax.set_title('Company Valuation Comparison', fontsize=16, fontweight='bold', pad=20)
            ax.grid(axis='y', alpha=0.3, linestyle='--')
            for bar in bars:
                height = bar.get_height()
                ax.text(bar.get_x() + bar.get_width() / 2, height,
                        f'${height:,.0f}M', ha='center', va='bottom', fontsize=9, fontweight='bold')
            plt.tight_layout()
            plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
            plt.close()
            img_buffer.seek(0)
            chart_images.append(("Valuation Comparison", img_buffer))

        # Revenue Comparison
        revenue_data = [(c["name"], c.get("revenue_usd", 0) / 1_000_000)
                        for c in companies_data if c.get("revenue_usd")]
        if revenue_data and len(revenue_data) >= 2:
            img_buffer = BytesIO()
            fig, ax = plt.subplots(figsize=(12, 7))
            names, values = zip(*sorted(revenue_data, key=lambda x: x[1], reverse=True))
            colors_bar = plt.cm.coolwarm(range(len(names)))
            bars = ax.barh(names, values, color=colors_bar, edgecolor='black', linewidth=1.5)
            ax.set_xlabel('Revenue (Millions USD)', fontsize=13, fontweight='bold')
            ax.set_title('Annual Revenue Comparison', fontsize=16, fontweight='bold', pad=20)
            ax.grid(axis='x', alpha=0.3, linestyle='--')
            for bar in bars:
                width = bar.get_width()
                ax.text(width, bar.get_y() + bar.get_height() / 2,
                        f'${width:,.0f}M', ha='left', va='center', fontsize=10, fontweight='bold')
            plt.tight_layout()
            plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
            plt.close()
            img_buffer.seek(0)
            chart_images.append(("Revenue Comparison", img_buffer))

        # Market Share Pie Chart
        market_share_data = [(c["name"], c.get("market_share_percent", 0))
                             for c in companies_data if c.get("market_share_percent")]
        if market_share_data and len(market_share_data) >= 2:
            img_buffer = BytesIO()
            fig, ax = plt.subplots(figsize=(10, 10))
            names, values = zip(*market_share_data)
            colors_pie = plt.cm.Set3(range(len(names)))
            wedges, texts, autotexts = ax.pie(values, labels=names, autopct='%1.1f%%',
                                              startangle=90, colors=colors_pie,
                                              textprops={'fontsize': 11, 'fontweight': 'bold'})
            ax.set_title('Market Share Distribution', fontsize=16, fontweight='bold', pad=20)
            plt.setp(autotexts, size=10, weight="bold", color="white")
            plt.tight_layout()
            plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
            plt.close()
            img_buffer.seek(0)
            chart_images.append(("Market Share Distribution", img_buffer))

        # Multi-metric Comparison (Radar Chart Style)
        metrics_available = []
        if any(c.get("funding_usd") for c in companies_data): metrics_available.append("Funding")
        if any(c.get("revenue_usd") for c in companies_data): metrics_available.append("Revenue")
        if any(c.get("valuation_usd") for c in companies_data): metrics_available.append("Valuation")
        if any(c.get("employee_count") for c in companies_data): metrics_available.append("Employees")

        if len(metrics_available) >= 3 and len(companies_data) >= 3:
            img_buffer = BytesIO()
            fig, ax = plt.subplots(figsize=(14, 8))

            top_companies = sorted(companies_data,
                                   key=lambda x: x.get("revenue_usd", 0) or x.get("valuation_usd", 0),
                                   reverse=True)[:5]

            x = range(len(top_companies))
            width = 0.2

            colors_multi = ['#2E86AB', '#A23B72', '#F18F01', '#C73E1D', '#6A994E']

            for i, metric in enumerate(metrics_available[:4]):
                if metric == "Funding":
                    values = [c.get("funding_usd", 0) / 1_000_000 for c in top_companies]
                elif metric == "Revenue":
                    values = [c.get("revenue_usd", 0) / 1_000_000 for c in top_companies]
                elif metric == "Valuation":
                    values = [c.get("valuation_usd", 0) / 1_000_000 for c in top_companies]
                else:
                    values = [c.get("employee_count", 0) / 1000 for c in top_companies]

                offset = width * (i - len(metrics_available) / 2)
                ax.bar([p + offset for p in x], values, width, label=metric, color=colors_multi[i])

            ax.set_xlabel('Companies', fontsize=13, fontweight='bold')
            ax.set_ylabel('Value (Millions USD / Thousands Employees)', fontsize=13, fontweight='bold')
            ax.set_title('Multi-Metric Company Comparison', fontsize=16, fontweight='bold', pad=20)
            ax.set_xticks(x)
            ax.set_xticklabels([c["name"] for c in top_companies], rotation=45, ha='right')
            ax.legend(fontsize=11)
            ax.grid(axis='y', alpha=0.3, linestyle='--')
            plt.tight_layout()
            plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
            plt.close()
            img_buffer.seek(0)
            chart_images.append(("Multi-Metric Comparison", img_buffer))

    # Chart 2: Timeline/Market Evolution
    timeline = extracted.get("timeline_data", [])
    if timeline and len(timeline) >= 2:
        img_buffer = BytesIO()
        fig, ax = plt.subplots(figsize=(14, 8))
        years = [t["year"] for t in sorted(timeline, key=lambda x: x["year"])]
        values = [t.get("value", 0) for t in sorted(timeline, key=lambda x: x["year"])]

        ax.plot(years, values, marker='o', linewidth=3, markersize=10,
                color='#2E86AB', markerfacecolor='#F18F01', markeredgewidth=2)
        ax.fill_between(years, values, alpha=0.3, color='#2E86AB')

        for i, (year, value) in enumerate(zip(years, values)):
            ax.annotate(f'${value:,.0f}M', xy=(year, value),
                        xytext=(0, 10), textcoords='offset points',
                        ha='center', fontsize=10, fontweight='bold',
                        bbox=dict(boxstyle='round,pad=0.5', facecolor='yellow', alpha=0.7))

        ax.set_xlabel('Year', fontsize=13, fontweight='bold')
        ax.set_ylabel('Market Size (Millions USD)', fontsize=13, fontweight='bold')
        ax.set_title('Market Evolution Over Time', fontsize=16, fontweight='bold', pad=20)
        ax.grid(True, alpha=0.3, linestyle='--')
        plt.tight_layout()
        plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
        plt.close()
        img_buffer.seek(0)
        chart_images.append(("Market Evolution", img_buffer))

    # Chart 3: Regional Breakdown
    regional = extracted.get("regional_breakdown", [])
    if regional and len(regional) >= 2:
        img_buffer = BytesIO()
        fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(16, 7))

        # Regional Market Size
        regions = [r["region"] for r in regional]
        sizes = [r.get("market_size_usd", 0) / 1_000_000 for r in regional]
        colors_region = plt.cm.tab10(range(len(regions)))

        bars = ax1.barh(regions, sizes, color=colors_region, edgecolor='black', linewidth=1.5)
        ax1.set_xlabel('Market Size (Millions USD)', fontsize=12, fontweight='bold')
        ax1.set_title('Regional Market Size Distribution', fontsize=14, fontweight='bold')
        ax1.grid(axis='x', alpha=0.3, linestyle='--')

        for bar in bars:
            width = bar.get_width()
            ax1.text(width, bar.get_y() + bar.get_height() / 2,
                     f'${width:,.0f}M', ha='left', va='center', fontsize=10, fontweight='bold')

        # Regional Growth Rates
        growth_rates = [r.get("growth_rate", 0) for r in regional]
        bars2 = ax2.bar(regions, growth_rates, color=colors_region, edgecolor='black', linewidth=1.5)
        ax2.set_ylabel('Growth Rate (%)', fontsize=12, fontweight='bold')
        ax2.set_title('Regional Growth Rates', fontsize=14, fontweight='bold')
        ax2.set_xticklabels(regions, rotation=45, ha='right')
        ax2.grid(axis='y', alpha=0.3, linestyle='--')

        for bar in bars2:
            height = bar.get_height()
            ax2.text(bar.get_x() + bar.get_width() / 2, height,
                     f'{height:.1f}%', ha='center', va='bottom', fontsize=10, fontweight='bold')

        plt.tight_layout()
        plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
        plt.close()
        img_buffer.seek(0)
        chart_images.append(("Regional Analysis", img_buffer))

    # Chart 4: Growth Projections
    market_metrics = extracted.get("market_metrics", {})
    projections = []
    if market_metrics.get("projected_size_2025"):
        projections.append((2025, market_metrics["projected_size_2025"]))
    if market_metrics.get("projected_size_2026"):
        projections.append((2026, market_metrics["projected_size_2026"]))
    if market_metrics.get("projected_size_2027"):
        projections.append((2027, market_metrics["projected_size_2027"]))

    if len(projections) >= 2:
        img_buffer = BytesIO()
        fig, ax = plt.subplots(figsize=(12, 7))
        years_proj, sizes_proj = zip(*projections)

        ax.plot(years_proj, sizes_proj, marker='s', linewidth=3, markersize=12,
                color='#A23B72', markerfacecolor='#F18F01', markeredgewidth=2,
                linestyle='--', label='Projected Growth')

        for year, size in projections:
            ax.annotate(f'${size / 1e9:.1f}B', xy=(year, size),
                        xytext=(0, 15), textcoords='offset points',
                        ha='center', fontsize=11, fontweight='bold',
                        bbox=dict(boxstyle='round,pad=0.5', facecolor='lightgreen', alpha=0.8))

        ax.set_xlabel('Year', fontsize=13, fontweight='bold')
        ax.set_ylabel('Projected Market Size (USD)', fontsize=13, fontweight='bold')
        ax.set_title('Market Size Projections (2025-2027)', fontsize=16, fontweight='bold', pad=20)
        ax.legend(fontsize=12)
        ax.grid(True, alpha=0.3, linestyle='--')
        plt.tight_layout()
        plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
        plt.close()
        img_buffer.seek(0)
        chart_images.append(("Market Projections", img_buffer))

    # Chart 5: Comparison Data (Side-by-side)
    comparison_data = extracted.get("comparison_data", [])
    for comparison in comparison_data[:4]:  # Up to 4 comparison charts
        if len(comparison.get("companies", [])) >= 2:
            img_buffer = BytesIO()
            fig, ax = plt.subplots(figsize=(12, 7))
            companies = [c["name"] for c in comparison["companies"]]
            values = [c["value"] for c in comparison["companies"]]
            colors_comp = plt.cm.tab20(range(len(companies)))

            bars = ax.barh(companies, values, color=colors_comp, edgecolor='black', linewidth=1.5)
            ax.set_title(f"{comparison['metric']} - Competitive Comparison",
                         fontsize=16, fontweight='bold', pad=20)
            ax.set_xlabel('Value', fontsize=13, fontweight='bold')
            ax.grid(axis='x', alpha=0.3, linestyle='--')

            for bar in bars:
                width = bar.get_width()
                ax.text(width, bar.get_y() + bar.get_height() / 2,
                        f'{width:,.0f}', ha='left', va='center',
                        fontsize=10, fontweight='bold')

            plt.tight_layout()
            plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
            plt.close()
            img_buffer.seek(0)
            chart_images.append((comparison['metric'], img_buffer))

    # Chart 6: Key Insights Dashboard
    insights = extracted.get("numeric_insights", [])
    if insights and len(insights) >= 4:
        insights = insights[:10]  # Top 10 insights
        img_buffer = BytesIO()
        fig, ax = plt.subplots(figsize=(14, 9))

        labels = [ins["label"][:50] + "..." if len(ins["label"]) > 50 else ins["label"]
                  for ins in insights]
        values = [ins["value"] for ins in insights]
        colors_insights = plt.cm.Spectral(range(len(insights)))

        bars = ax.barh(labels, values, color=colors_insights, edgecolor='black', linewidth=1.5)
        ax.set_title('Key Metrics & Strategic Insights', fontsize=16, fontweight='bold', pad=20)
        ax.set_xlabel('Value', fontsize=13, fontweight='bold')
        ax.grid(axis='x', alpha=0.3, linestyle='--')

        for bar in bars:
            width = bar.get_width()
            ax.text(width, bar.get_y() + bar.get_height() / 2,
                    f'{width:,.0f}', ha='left', va='center',
                    fontsize=9, fontweight='bold')

        plt.tight_layout()
        plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
        plt.close()
        img_buffer.seek(0)
        chart_images.append(("Key Insights Dashboard", img_buffer))

    # ===================== 8️⃣ PDF GENERATION WITH PROFESSIONAL FORMATTING =====================
    pdf_path = "generated_report.pdf"
    doc = SimpleDocTemplate(pdf_path, pagesize=letter,
                            topMargin=0.75 * inch, bottomMargin=0.75 * inch,
                            leftMargin=0.75 * inch, rightMargin=0.75 * inch)
    story = []

    # ===== COVER PAGE =====
    story.append(Spacer(1, 2 * inch))
    story.append(Paragraph(report_title, title_style))
    story.append(Spacer(1, 0.3 * inch))

    subtitle_style = ParagraphStyle(
        'Subtitle',
        parent=styles['Normal'],
        fontSize=14,
        textColor=colors.HexColor('#555555'),
        alignment=TA_CENTER,
        spaceAfter=20
    )
    story.append(Paragraph("Comprehensive Market Analysis & Competitive Benchmark", subtitle_style))
    story.append(Spacer(1, 0.5 * inch))

    date_style = ParagraphStyle(
        'DateStyle',
        parent=styles['Normal'],
        fontSize=12,
        textColor=colors.HexColor('#777777'),
        alignment=TA_CENTER
    )
    story.append(Paragraph(f"<b>Report Date:</b> {TODAY}", date_style))
    story.append(Spacer(1, 0.3 * inch))

    story.append(PageBreak())

    # ===== TABLE OF CONTENTS =====
    story.append(Paragraph("Table of Contents", heading1_style))
    story.append(Spacer(1, 0.2 * inch))

    toc_items = [
        "Executive Summary",
        "Market Overview & Dynamics",
        "Competitive Landscape Analysis",
        "Detailed Key Players Analysis",
        "Financial Benchmarks & Metrics",
        "Strategic Insights & Recommendations",
        "Market Trends & Future Outlook",
        "Data Visualizations",
        "Key Facts & Figures",
        "Conclusion"
    ]

    for i, item in enumerate(toc_items, 1):
        story.append(Paragraph(f"{i}. {item}", body_style))
        story.append(Spacer(1, 8))

    story.append(PageBreak())

    # ===== MAIN CONTENT =====
    # Parse analysis text and format with custom styles
    sections = analysis_text.split("**")

    for i, section in enumerate(sections):
        section = section.strip()
        if not section:
            continue

        # Check if this is a header (odd index in split result)
        if i % 2 == 1:  # This is a header
            # Determine header level
            if any(keyword in section.lower() for keyword in
                   ['executive summary', 'market overview', 'competitive landscape',
                    'key players', 'financial benchmarks', 'strategic insights',
                    'market trends', 'conclusion']):
                story.append(Paragraph(section, heading1_style))
            else:
                story.append(Paragraph(section, heading2_style))
            story.append(Spacer(1, 0.1 * inch))
        else:  # This is body text
            # Split into paragraphs
            paragraphs = section.split('\n\n')
            for para in paragraphs:
                para = para.strip()
                if para:
                    # Check if it's a bullet point
                    if para.startswith('-') or para.startswith('•'):
                        story.append(Paragraph(para, bullet_style))
                    else:
                        story.append(Paragraph(para, body_style))
                    story.append(Spacer(1, 0.1 * inch))

    # ===== DATA VISUALIZATIONS SECTION =====
    if chart_images:
        story.append(PageBreak())
        story.append(Paragraph("Data Visualizations & Charts", heading1_style))
        story.append(Spacer(1, 0.3 * inch))

        for chart_title, img_buffer in chart_images:
            story.append(Paragraph(chart_title, heading2_style))
            story.append(Spacer(1, 0.15 * inch))

            try:
                story.append(Image(img_buffer, width=6.5 * inch, height=4.3 * inch))
            except:
                story.append(Paragraph(f"[Chart: {chart_title}]", body_style))

            story.append(Spacer(1, 0.3 * inch))

    # ===== KEY FACTS SECTION =====
    if extracted.get("key_facts"):
        story.append(PageBreak())
        story.append(Paragraph("Key Facts & Figures", heading1_style))
        story.append(Spacer(1, 0.2 * inch))

        for i, fact in enumerate(extracted["key_facts"], 1):
            fact_style = ParagraphStyle(
                'FactStyle',
                parent=body_style,
                leftIndent=20,
                bulletText='→',
                bulletFontSize=12,
                bulletColor=colors.HexColor('#2E86AB')
            )
            story.append(Paragraph(f"<b>{i}.</b> {fact}", fact_style))
            story.append(Spacer(1, 0.08 * inch))

    # ===== COMPANY DATA TABLE =====
    if companies_data and len(companies_data) >= 2:
        story.append(PageBreak())
        story.append(Paragraph("Detailed Company Comparison Table", heading1_style))
        story.append(Spacer(1, 0.2 * inch))

        # Prepare table data
        table_data = [['Company', 'Funding\n(M USD)', 'Valuation\n(M USD)',
                       'Revenue\n(M USD)', 'Market\nShare %', 'Employees']]

        for company in companies_data[:10]:  # Top 10 companies
            row = [
                company.get("name", "N/A"),
                f"${company.get('funding_usd', 0) / 1e6:,.0f}" if company.get('funding_usd') else "N/A",
                f"${company.get('valuation_usd', 0) / 1e6:,.0f}" if company.get('valuation_usd') else "N/A",
                f"${company.get('revenue_usd', 0) / 1e6:,.0f}" if company.get('revenue_usd') else "N/A",
                f"{company.get('market_share_percent', 0):.1f}%" if company.get('market_share_percent') else "N/A",
                f"{company.get('employee_count', 0):,}" if company.get('employee_count') else "N/A"
            ]
            table_data.append(row)

        # Create table
        table = Table(table_data, colWidths=[1.5 * inch, 1 * inch, 1 * inch, 1 * inch, 0.8 * inch, 0.9 * inch])
        table.setStyle(TableStyle([
            # Header styling
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#2E86AB')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, 0), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 10),
            ('BOTTOMPADDING', (0, 0), (-1, 0), 12),

            # Body styling
            ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
            ('TEXTCOLOR', (0, 1), (-1, -1), colors.black),
            ('ALIGN', (1, 1), (-1, -1), 'RIGHT'),
            ('ALIGN', (0, 1), (0, -1), 'LEFT'),
            ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
            ('FONTSIZE', (0, 1), (-1, -1), 9),
            ('TOPPADDING', (0, 1), (-1, -1), 6),
            ('BOTTOMPADDING', (0, 1), (-1, -1), 6),

            # Grid
            ('GRID', (0, 0), (-1, -1), 1, colors.black),
            ('LINEBELOW', (0, 0), (-1, 0), 2, colors.black),

            # Alternating row colors
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.lightgrey]),
        ]))

        story.append(table)
        story.append(Spacer(1, 0.3 * inch))

    # ===== FINAL PAGE =====
    story.append(PageBreak())
    story.append(Spacer(1, 2 * inch))

    final_note_style = ParagraphStyle(
        'FinalNote',
        parent=styles['Normal'],
        fontSize=11,
        textColor=colors.HexColor('#555555'),
        alignment=TA_CENTER,
        leading=16
    )

    story.append(Paragraph(
        "<b>End of Report</b><br/><br/>"
        "This comprehensive analysis was generated using advanced web research<br/>"
        "and data extraction techniques. All data points are sourced from<br/>"
        "publicly available information as of the report date.",
        final_note_style
    ))

    # Build PDF
    doc.build(story)

    # ===================== 9️⃣ OPEN IN BROWSER =====================
    abs_path = os.path.abspath(pdf_path)
    webbrowser.open(f"file:///{abs_path}")

    return f"""
✅ **ULTRA-COMPREHENSIVE REPORT GENERATED SUCCESSFULLY!**

📊 **Report Statistics:**
- Total Companies Analyzed: {len(companies_data)}
- Visualizations Created: {len(chart_images)}
- Key Facts Extracted: {len(extracted.get('key_facts', []))}
- Data Points: {len(extracted.get('numeric_insights', []))}

📥 **Download Link:**
http://localhost:8000/ai/insight/generated_report.pdf

🎨 **Features Included:**
✓ Professional formatting with colors
✓ Bold, colored section headers
✓ {len(chart_images)} detailed charts and visualizations
✓ Comprehensive competitive analysis
✓ Financial benchmarking tables
✓ Regional breakdowns
✓ Market projections
✓ Strategic recommendations

The report has been automatically opened in your browser!
"""@tool
def generate_full_report(user_query: str) -> str:
    """
    Generates a comprehensive, professional PDF report with:
    - Deep web research
    - Professional formatting with colors
    - Bold, colored section headers
    - Multiple charts and visualizations
    - Detailed analysis
    - Tables and comparisons
    """

    # ===================== 1️⃣ TITLE REFORMULATION =====================
    title_prompt = f"""
Convert this user query into a professional report title (max 10 words):
Query: {user_query}

Return ONLY the title, nothing else.
"""
    report_title = llm.invoke(title_prompt).content.strip()

    # ===================== 2️⃣ ENHANCED SEARCH PLANNING =====================
    planning_prompt = f"""
    You are a senior research analyst.

    From the query below, generate 15-20 precise, diverse web search questions covering:
    
    FINANCIAL METRICS:
    - Market size and growth rates (with years and percentages)
    - Revenue data for top 10+ competitors
    - Funding rounds, valuations, and investment trends
    - Profitability metrics and margins
    - Historical financial performance (3-5 years)
    
    COMPETITIVE INTELLIGENCE:
    - Top 10-15 competitors with specific metrics
    - Market share distribution
    - Competitive advantages and differentiators
    - Recent strategic moves and acquisitions
    - Pricing strategies and business models
    
    MARKET DYNAMICS:
    - Year-over-year growth data (multiple years)
    - Regional distribution and geographic presence
    - Customer base and user statistics
    - Market trends and forecasts (2024-2028)
    - Technology stack and innovation
    
    STRATEGIC ANALYSIS:
    - Strategic partnerships and alliances
    - Product offerings and roadmaps
    - Customer segments and use cases
    - Barriers to entry and exit
    - Regulatory environment

    QUERY:
    {user_query}

    Return JSON ONLY:
    {{
      "search_queries": ["...", "..."]
    }}
    """
    try:
        plan = json.loads(llm.invoke(planning_prompt).content)
        search_queries = plan["search_queries"]
    except Exception:
        search_queries = [user_query] * 3

    # ===================== 3️⃣ DEEP WEB SEARCH =====================
    tavily = TavilySearch(
        search_depth="advanced",
        include_raw_content=True,
        max_results=15  # Increased for more data
    )

    raw_web_texts = []

    for q in search_queries:
        try:
            r = tavily.invoke({"query": q})
            if isinstance(r, dict) and "results" in r:
                for res in r["results"]:
                    if res.get("raw_content"):
                        raw_web_texts.append(res["raw_content"])
        except Exception:
            pass

    web_corpus = "\n\n".join(raw_web_texts)[:120000]  # Increased limit

    if not web_corpus.strip():
        return "❌ No reliable public data was found for this query."

    # ===================== 4️⃣ ENHANCED STRUCTURED EXTRACTION =====================
    extraction_prompt = f"""
    Extract ALL verifiable numeric information from the text below.
    Be EXTREMELY thorough - extract every number, percentage, date, and metric.

    Return JSON in this exact format:

    {{
      "companies": [
        {{
          "name": "...",
          "funding_usd": number | null,
          "valuation_usd": number | null,
          "revenue_usd": number | null,
          "revenue_year": number | null,
          "market_share_percent": number | null,
          "year_founded": number | null,
          "employee_count": number | null,
          "growth_rate_percent": number | null,
          "customers_count": number | null,
          "headquarters": "..." | null,
          "key_products": ["..."],
          "competitive_advantage": "..." | null,
          "recent_funding_round": "..." | null
        }}
      ],
      "market_metrics": {{
        "total_market_size_usd": number | null,
        "growth_rate_percent": number | null,
        "year": number | null,
        "projected_size_2025": number | null,
        "projected_size_2026": number | null,
        "projected_size_2027": number | null,
        "cagr_percent": number | null
      }},
      "key_facts": ["..."],
      "numeric_insights": [
        {{"label": "...", "value": number, "unit": "...", "year": number | null}}
      ],
      "comparison_data": [
        {{
          "metric": "...",
          "companies": [{{"name": "...", "value": number, "year": number | null}}]
        }}
      ],
      "timeline_data": [
        {{"year": number, "event": "...", "value": number | null, "metric": "..."}}
      ],
      "regional_breakdown": [
        {{"region": "...", "market_size_usd": number | null, "growth_rate": number | null}}
      ],
      "industry_trends": ["..."],
      "strategic_insights": ["..."]
    }}

    Extract EVERYTHING. Do not skip any numbers.

    TEXT:
    {web_corpus}
    """
    try:
        extracted = json.loads(llm.invoke(extraction_prompt).content)
    except Exception:
        extracted = {
            "companies": [],
            "key_facts": [],
            "numeric_insights": [],
            "market_metrics": {},
            "timeline_data": [],
            "comparison_data": [],
            "regional_breakdown": [],
            "industry_trends": [],
            "strategic_insights": []
        }

    # ===================== 5️⃣ ULTRA-DETAILED ANALYTICAL REPORT =====================
    analysis_prompt = f"""
    Write an ULTRA-COMPREHENSIVE, HIGHLY DETAILED professional benchmark report based ONLY on the data below.

    Each section should be 5-8 PARAGRAPHS with extensive data points, analysis, and insights.

    Structure:

    **Executive Summary**
    - Comprehensive market overview with ALL available numbers
    - Detailed overview of top 8-10 competitors with ALL metrics
    - Deep analysis of market trends and dynamics
    - Critical insights backed by specific data
    - Strategic recommendations with justifications
    - Risk assessment and opportunities
    (Minimum 6 paragraphs with extensive detail)

    **Market Overview & Dynamics**
    - Total addressable market (TAM) with multiple data sources
    - Historical growth trends (multiple years with specific percentages)
    - Detailed regional breakdown with ALL geographic data
    - Market maturity analysis and stage assessment
    - Market drivers and inhibitors with data
    - Projected growth scenarios (2025-2027) with numbers
    - Comparative analysis with adjacent markets
    (Minimum 7 paragraphs with extensive analysis)

    **Competitive Landscape Analysis**
    - Comprehensive analysis of ALL competitors found (8-15 companies)
    - Detailed comparison: funding, valuation, revenue, market share
    - Competitive positioning matrix with strategic groups
    - Technology and product differentiation analysis
    - Business model comparison and analysis
    - Competitive advantages and moats for each player
    - Market concentration and fragmentation analysis
    (Minimum 8 paragraphs with deep competitive intelligence)

    **Detailed Key Players Analysis**
    For EACH major competitor (ALL companies with data):
    - Complete company profile with founding story
    - Comprehensive financial metrics (ALL available data)
    - Market position and strategic positioning
    - Detailed product/service portfolio analysis
    - Technology stack and innovation approach
    - Customer base and market segments
    - Growth trajectory and historical performance
    - Strengths, weaknesses, opportunities, threats
    - Recent developments, partnerships, acquisitions
    - Future outlook and strategic direction
    (Minimum 5-7 paragraphs PER company)

    **Financial Benchmarks & Metrics**
    - Comprehensive funding comparison across ALL competitors
    - Revenue analysis and multiples for ALL companies
    - Valuation trends and analysis (with comparisons)
    - Profitability metrics where available
    - Investment patterns and investor analysis
    - Financial health indicators
    - Revenue growth rates and trajectories
    - Burn rate and runway analysis where applicable
    (Minimum 6 paragraphs with extensive financial analysis)

    **Strategic Insights & Recommendations**
    - 15-20 detailed, actionable bullet points
    - Each backed by multiple specific data points
    - Include numbers, percentages, year-over-year comparisons
    - Strategic implications for each insight
    - Prioritized by impact and feasibility
    - Risk assessment for each recommendation

    **Market Trends & Future Outlook**
    - Comprehensive analysis of emerging patterns (with data)
    - Technology trends and innovation analysis
    - Customer behavior and preference shifts
    - Regulatory and policy impacts
    - Growth opportunities with market sizing
    - Potential risks and mitigation strategies
    - Scenario analysis (bullish, base, bearish)
    - Future outlook (2025-2027) with detailed projections
    (Minimum 7 paragraphs with forward-looking analysis)

    **Regional & Geographic Analysis**
    - Detailed breakdown by region (with ALL data)
    - Growth rates and market penetration by geography
    - Competitive dynamics in each region
    - Regional opportunities and challenges
    - Cross-regional comparisons and insights
    (Minimum 5 paragraphs if data available)

    **Technology & Innovation Analysis**
    - Technology stack comparison across competitors
    - Innovation approaches and R&D investment
    - Patent analysis and IP positioning
    - Emerging technologies and their impact
    - Technology adoption trends
    (Minimum 4 paragraphs if data available)

    **Conclusion & Strategic Recommendations**
    - Comprehensive summary of ALL key findings
    - Prioritized strategic recommendations (8-12 items)
    - Implementation roadmap suggestions
    - Success metrics and KPIs
    - Risk mitigation strategies
    - Future predictions with confidence levels
    (Minimum 6 paragraphs with actionable conclusions)

    CRITICAL RULES:
    - Use SPECIFIC NUMBERS, PERCENTAGES, and DATA in EVERY paragraph
    - NO generic statements - everything must be data-driven
    - Include year references for ALL metrics
    - Compare and contrast extensively
    - Provide context and analysis, not just data
    - Each section should tell a complete story

    DATA:
    {json.dumps(extracted, indent=2)}
    """
    analysis_text = llm.invoke(analysis_prompt).content

    # ===================== 6️⃣ CUSTOM STYLES FOR PDF =====================
    styles = getSampleStyleSheet()

    # Custom Title Style
    title_style = ParagraphStyle(
        'CustomTitle',
        parent=styles['Title'],
        fontSize=28,
        textColor=colors.HexColor('#1a237e'),  # Dark blue
        spaceAfter=30,
        alignment=TA_CENTER,
        fontName='Helvetica-Bold'
    )

    # Custom Heading 1 Style
    heading1_style = ParagraphStyle(
        'CustomHeading1',
        parent=styles['Heading1'],
        fontSize=18,
        textColor=colors.HexColor('#2E86AB'),  # Blue
        spaceAfter=16,
        spaceBefore=24,
        fontName='Helvetica-Bold',
        borderWidth=2,
        borderColor=colors.HexColor('#2E86AB'),
        borderPadding=8,
        backColor=colors.HexColor('#E3F2FD')  # Light blue background
    )

    # Custom Heading 2 Style
    heading2_style = ParagraphStyle(
        'CustomHeading2',
        parent=styles['Heading2'],
        fontSize=14,
        textColor=colors.HexColor('#A23B72'),  # Purple
        spaceAfter=12,
        spaceBefore=16,
        fontName='Helvetica-Bold',
        leftIndent=10
    )

    # Custom Body Style
    body_style = ParagraphStyle(
        'CustomBody',
        parent=styles['BodyText'],
        fontSize=11,
        alignment=TA_JUSTIFY,
        spaceAfter=12,
        leading=16
    )

    # Custom Bullet Style
    bullet_style = ParagraphStyle(
        'CustomBullet',
        parent=styles['BodyText'],
        fontSize=10,
        leftIndent=20,
        bulletIndent=10,
        spaceAfter=8
    )

    # ===================== 7️⃣ COMPREHENSIVE CHART GENERATION =====================
    chart_images = []

    # Chart 1: Company Financial Comparison (Multiple Metrics)
    companies_data = extracted.get("companies", [])
    if companies_data:
        # Funding Comparison
        funding_data = [(c["name"], c.get("funding_usd", 0) / 1_000_000)
                        for c in companies_data if c.get("funding_usd")]
        if funding_data and len(funding_data) >= 2:
            img_buffer = BytesIO()
            fig, ax = plt.subplots(figsize=(12, 7))
            names, values = zip(*sorted(funding_data, key=lambda x: x[1], reverse=True))
            colors_bar = plt.cm.viridis(range(len(names)))
            bars = ax.barh(names, values, color=colors_bar)
            ax.set_xlabel('Funding (Millions USD)', fontsize=13, fontweight='bold')
            ax.set_title('Total Funding Comparison', fontsize=16, fontweight='bold', pad=20)
            ax.grid(axis='x', alpha=0.3, linestyle='--')
            for i, bar in enumerate(bars):
                width = bar.get_width()
                ax.text(width, bar.get_y() + bar.get_height()/2,
                        f'${width:,.0f}M', ha='left', va='center', fontsize=10, fontweight='bold')
            plt.tight_layout()
            plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
            plt.close()
            img_buffer.seek(0)
            chart_images.append(("Funding Comparison", img_buffer))

        # Valuation Comparison
        valuation_data = [(c["name"], c.get("valuation_usd", 0) / 1_000_000)
                          for c in companies_data if c.get("valuation_usd")]
        if valuation_data and len(valuation_data) >= 2:
            img_buffer = BytesIO()
            fig, ax = plt.subplots(figsize=(12, 7))
            names, values = zip(*sorted(valuation_data, key=lambda x: x[1], reverse=True))
            colors_bar = plt.cm.plasma(range(len(names)))
            bars = ax.bar(range(len(names)), values, color=colors_bar, edgecolor='black', linewidth=1.5)
            ax.set_xticks(range(len(names)))
            ax.set_xticklabels(names, rotation=45, ha='right')
            ax.set_ylabel('Valuation (Millions USD)', fontsize=13, fontweight='bold')
            ax.set_title('Company Valuation Comparison', fontsize=16, fontweight='bold', pad=20)
            ax.grid(axis='y', alpha=0.3, linestyle='--')
            for bar in bars:
                height = bar.get_height()
                ax.text(bar.get_x() + bar.get_width()/2, height,
                        f'${height:,.0f}M', ha='center', va='bottom', fontsize=9, fontweight='bold')
            plt.tight_layout()
            plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
            plt.close()
            img_buffer.seek(0)
            chart_images.append(("Valuation Comparison", img_buffer))

        # Revenue Comparison
        revenue_data = [(c["name"], c.get("revenue_usd", 0) / 1_000_000)
                        for c in companies_data if c.get("revenue_usd")]
        if revenue_data and len(revenue_data) >= 2:
            img_buffer = BytesIO()
            fig, ax = plt.subplots(figsize=(12, 7))
            names, values = zip(*sorted(revenue_data, key=lambda x: x[1], reverse=True))
            colors_bar = plt.cm.coolwarm(range(len(names)))
            bars = ax.barh(names, values, color=colors_bar, edgecolor='black', linewidth=1.5)
            ax.set_xlabel('Revenue (Millions USD)', fontsize=13, fontweight='bold')
            ax.set_title('Annual Revenue Comparison', fontsize=16, fontweight='bold', pad=20)
            ax.grid(axis='x', alpha=0.3, linestyle='--')
            for bar in bars:
                width = bar.get_width()
                ax.text(width, bar.get_y() + bar.get_height()/2,
                        f'${width:,.0f}M', ha='left', va='center', fontsize=10, fontweight='bold')
            plt.tight_layout()
            plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
            plt.close()
            img_buffer.seek(0)
            chart_images.append(("Revenue Comparison", img_buffer))

        # Market Share Pie Chart
        market_share_data = [(c["name"], c.get("market_share_percent", 0))
                             for c in companies_data if c.get("market_share_percent")]
        if market_share_data and len(market_share_data) >= 2:
            img_buffer = BytesIO()
            fig, ax = plt.subplots(figsize=(10, 10))
            names, values = zip(*market_share_data)
            colors_pie = plt.cm.Set3(range(len(names)))
            wedges, texts, autotexts = ax.pie(values, labels=names, autopct='%1.1f%%',
                                                startangle=90, colors=colors_pie,
                                                textprops={'fontsize': 11, 'fontweight': 'bold'})
            ax.set_title('Market Share Distribution', fontsize=16, fontweight='bold', pad=20)
            plt.setp(autotexts, size=10, weight="bold", color="white")
            plt.tight_layout()
            plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
            plt.close()
            img_buffer.seek(0)
            chart_images.append(("Market Share Distribution", img_buffer))

        # Multi-metric Comparison (Radar Chart Style)
        metrics_available = []
        if any(c.get("funding_usd") for c in companies_data): metrics_available.append("Funding")
        if any(c.get("revenue_usd") for c in companies_data): metrics_available.append("Revenue")
        if any(c.get("valuation_usd") for c in companies_data): metrics_available.append("Valuation")
        if any(c.get("employee_count") for c in companies_data): metrics_available.append("Employees")

        if len(metrics_available) >= 3 and len(companies_data) >= 3:
            img_buffer = BytesIO()
            fig, ax = plt.subplots(figsize=(14, 8))

            top_companies = sorted(companies_data,
                                   key=lambda x: x.get("revenue_usd", 0) or x.get("valuation_usd", 0),
                                   reverse=True)[:5]

            x = range(len(top_companies))
            width = 0.2

            colors_multi = ['#2E86AB', '#A23B72', '#F18F01', '#C73E1D', '#6A994E']

            for i, metric in enumerate(metrics_available[:4]):
                if metric == "Funding":
                    values = [c.get("funding_usd", 0) / 1_000_000 for c in top_companies]
                elif metric == "Revenue":
                    values = [c.get("revenue_usd", 0) / 1_000_000 for c in top_companies]
                elif metric == "Valuation":
                    values = [c.get("valuation_usd", 0) / 1_000_000 for c in top_companies]
                else:
                    values = [c.get("employee_count", 0) / 1000 for c in top_companies]

                offset = width * (i - len(metrics_available)/2)
                ax.bar([p + offset for p in x], values, width, label=metric, color=colors_multi[i])

            ax.set_xlabel('Companies', fontsize=13, fontweight='bold')
            ax.set_ylabel('Value (Millions USD / Thousands Employees)', fontsize=13, fontweight='bold')
            ax.set_title('Multi-Metric Company Comparison', fontsize=16, fontweight='bold', pad=20)
            ax.set_xticks(x)
            ax.set_xticklabels([c["name"] for c in top_companies], rotation=45, ha='right')
            ax.legend(fontsize=11)
            ax.grid(axis='y', alpha=0.3, linestyle='--')
            plt.tight_layout()
            plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
            plt.close()
            img_buffer.seek(0)
            chart_images.append(("Multi-Metric Comparison", img_buffer))

    # Chart 2: Timeline/Market Evolution
    timeline = extracted.get("timeline_data", [])
    if timeline and len(timeline) >= 2:
        img_buffer = BytesIO()
        fig, ax = plt.subplots(figsize=(14, 8))
        years = [t["year"] for t in sorted(timeline, key=lambda x: x["year"])]
        values = [t.get("value", 0) for t in sorted(timeline, key=lambda x: x["year"])]

        ax.plot(years, values, marker='o', linewidth=3, markersize=10,
                color='#2E86AB', markerfacecolor='#F18F01', markeredgewidth=2)
        ax.fill_between(years, values, alpha=0.3, color='#2E86AB')

        for i, (year, value) in enumerate(zip(years, values)):
            ax.annotate(f'${value:,.0f}M', xy=(year, value),
                        xytext=(0, 10), textcoords='offset points',
                        ha='center', fontsize=10, fontweight='bold',
                        bbox=dict(boxstyle='round,pad=0.5', facecolor='yellow', alpha=0.7))

        ax.set_xlabel('Year', fontsize=13, fontweight='bold')
        ax.set_ylabel('Market Size (Millions USD)', fontsize=13, fontweight='bold')
        ax.set_title('Market Evolution Over Time', fontsize=16, fontweight='bold', pad=20)
        ax.grid(True, alpha=0.3, linestyle='--')
        plt.tight_layout()
        plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
        plt.close()
        img_buffer.seek(0)
        chart_images.append(("Market Evolution", img_buffer))

    # Chart 3: Regional Breakdown
    regional = extracted.get("regional_breakdown", [])
    if regional and len(regional) >= 2:
        img_buffer = BytesIO()
        fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(16, 7))

        # Regional Market Size
        regions = [r["region"] for r in regional]
        sizes = [r.get("market_size_usd", 0) / 1_000_000 for r in regional]
        colors_region = plt.cm.tab10(range(len(regions)))

        bars = ax1.barh(regions, sizes, color=colors_region, edgecolor='black', linewidth=1.5)
        ax1.set_xlabel('Market Size (Millions USD)', fontsize=12, fontweight='bold')
        ax1.set_title('Regional Market Size Distribution', fontsize=14, fontweight='bold')
        ax1.grid(axis='x', alpha=0.3, linestyle='--')

        for bar in bars:
            width = bar.get_width()
            ax1.text(width, bar.get_y() + bar.get_height()/2,
                     f'${width:,.0f}M', ha='left', va='center', fontsize=10, fontweight='bold')

        # Regional Growth Rates
        growth_rates = [r.get("growth_rate", 0) for r in regional]
        bars2 = ax2.bar(regions, growth_rates, color=colors_region, edgecolor='black', linewidth=1.5)
        ax2.set_ylabel('Growth Rate (%)', fontsize=12, fontweight='bold')
        ax2.set_title('Regional Growth Rates', fontsize=14, fontweight='bold')
        ax2.set_xticklabels(regions, rotation=45, ha='right')
        ax2.grid(axis='y', alpha=0.3, linestyle='--')

        for bar in bars2:
            height = bar.get_height()
            ax2.text(bar.get_x() + bar.get_width()/2, height,
                     f'{height:.1f}%', ha='center', va='bottom', fontsize=10, fontweight='bold')

        plt.tight_layout()
        plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
        plt.close()
        img_buffer.seek(0)
        chart_images.append(("Regional Analysis", img_buffer))

    # Chart 4: Growth Projections
    market_metrics = extracted.get("market_metrics", {})
    projections = []
    if market_metrics.get("projected_size_2025"):
        projections.append((2025, market_metrics["projected_size_2025"]))
    if market_metrics.get("projected_size_2026"):
        projections.append((2026, market_metrics["projected_size_2026"]))
    if market_metrics.get("projected_size_2027"):
        projections.append((2027, market_metrics["projected_size_2027"]))

    if len(projections) >= 2:
        img_buffer = BytesIO()
        fig, ax = plt.subplots(figsize=(12, 7))
        years_proj, sizes_proj = zip(*projections)

        ax.plot(years_proj, sizes_proj, marker='s', linewidth=3, markersize=12,
                color='#A23B72', markerfacecolor='#F18F01', markeredgewidth=2,
                linestyle='--', label='Projected Growth')

        for year, size in projections:
            ax.annotate(f'${size/1e9:.1f}B', xy=(year, size),
                        xytext=(0, 15), textcoords='offset points',
                        ha='center', fontsize=11, fontweight='bold',
                        bbox=dict(boxstyle='round,pad=0.5', facecolor='lightgreen', alpha=0.8))

        ax.set_xlabel('Year', fontsize=13, fontweight='bold')
        ax.set_ylabel('Projected Market Size (USD)', fontsize=13, fontweight='bold')
        ax.set_title('Market Size Projections (2025-2027)', fontsize=16, fontweight='bold', pad=20)
        ax.legend(fontsize=12)
        ax.grid(True, alpha=0.3, linestyle='--')
        plt.tight_layout()
        plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
        plt.close()
        img_buffer.seek(0)
        chart_images.append(("Market Projections", img_buffer))

    # Chart 5: Comparison Data (Side-by-side)
    comparison_data = extracted.get("comparison_data", [])
    for comparison in comparison_data[:4]:  # Up to 4 comparison charts
        if len(comparison.get("companies", [])) >= 2:
            img_buffer = BytesIO()
            fig, ax = plt.subplots(figsize=(12, 7))
            companies = [c["name"] for c in comparison["companies"]]
            values = [c["value"] for c in comparison["companies"]]
            colors_comp = plt.cm.tab20(range(len(companies)))

            bars = ax.barh(companies, values, color=colors_comp, edgecolor='black', linewidth=1.5)
            ax.set_title(f"{comparison['metric']} - Competitive Comparison",
                         fontsize=16, fontweight='bold', pad=20)
            ax.set_xlabel('Value', fontsize=13, fontweight='bold')
            ax.grid(axis='x', alpha=0.3, linestyle='--')

            for bar in bars:
                width = bar.get_width()
                ax.text(width, bar.get_y() + bar.get_height()/2,
                        f'{width:,.0f}', ha='left', va='center',
                        fontsize=10, fontweight='bold')

            plt.tight_layout()
            plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
            plt.close()
            img_buffer.seek(0)
            chart_images.append((comparison['metric'], img_buffer))

    # Chart 6: Key Insights Dashboard
    insights = extracted.get("numeric_insights", [])
    if insights and len(insights) >= 4:
        insights = insights[:10]  # Top 10 insights
        img_buffer = BytesIO()
        fig, ax = plt.subplots(figsize=(14, 9))

        labels = [ins["label"][:50] + "..." if len(ins["label"]) > 50 else ins["label"]
                  for ins in insights]
        values = [ins["value"] for ins in insights]
        colors_insights = plt.cm.Spectral(range(len(insights)))

        bars = ax.barh(labels, values, color=colors_insights, edgecolor='black', linewidth=1.5)
        ax.set_title('Key Metrics & Strategic Insights', fontsize=16, fontweight='bold', pad=20)
        ax.set_xlabel('Value', fontsize=13, fontweight='bold')
        ax.grid(axis='x', alpha=0.3, linestyle='--')

        for bar in bars:
            width = bar.get_width()
            ax.text(width, bar.get_y() + bar.get_height()/2,
                    f'{width:,.0f}', ha='left', va='center',
                    fontsize=9, fontweight='bold')

        plt.tight_layout()
        plt.savefig(img_buffer, format="png", dpi=200, bbox_inches='tight')
        plt.close()
        img_buffer.seek(0)
        chart_images.append(("Key Insights Dashboard", img_buffer))

    # ===================== 8️⃣ PDF GENERATION WITH PROFESSIONAL FORMATTING =====================
    pdf_path = "generated_report.pdf"
    doc = SimpleDocTemplate(pdf_path, pagesize=letter,
                            topMargin=0.75*inch, bottomMargin=0.75*inch,
                            leftMargin=0.75*inch, rightMargin=0.75*inch)
    story = []

    # ===== COVER PAGE =====
    story.append(Spacer(1, 2*inch))
    story.append(Paragraph(report_title, title_style))
    story.append(Spacer(1, 0.3*inch))

    subtitle_style = ParagraphStyle(
        'Subtitle',
        parent=styles['Normal'],
        fontSize=14,
        textColor=colors.HexColor('#555555'),
        alignment=TA_CENTER,
        spaceAfter=20
    )
    story.append(Paragraph("Comprehensive Market Analysis & Competitive Benchmark", subtitle_style))
    story.append(Spacer(1, 0.5*inch))

    date_style = ParagraphStyle(
        'DateStyle',
        parent=styles['Normal'],
        fontSize=12,
        textColor=colors.HexColor('#777777'),
        alignment=TA_CENTER
    )
    story.append(Paragraph(f"<b>Report Date:</b> {TODAY}", date_style))
    story.append(Spacer(1, 0.3*inch))

    story.append(PageBreak())

    # ===== TABLE OF CONTENTS =====
    story.append(Paragraph("Table of Contents", heading1_style))
    story.append(Spacer(1, 0.2*inch))

    toc_items = [
        "Executive Summary",
        "Market Overview & Dynamics",
        "Competitive Landscape Analysis",
        "Detailed Key Players Analysis",
        "Financial Benchmarks & Metrics",
        "Strategic Insights & Recommendations",
        "Market Trends & Future Outlook",
        "Data Visualizations",
        "Key Facts & Figures",
        "Conclusion"
    ]

    for i, item in enumerate(toc_items, 1):
        story.append(Paragraph(f"{i}. {item}", body_style))
        story.append(Spacer(1, 8))

    story.append(PageBreak())

    # ===== MAIN CONTENT =====
    # Parse analysis text and format with custom styles
    sections = analysis_text.split("**")

    for i, section in enumerate(sections):
        section = section.strip()
        if not section:
            continue

        # Check if this is a header (odd index in split result)
        if i % 2 == 1:  # This is a header
            # Determine header level
            if any(keyword in section.lower() for keyword in
                   ['executive summary', 'market overview', 'competitive landscape',
                    'key players', 'financial benchmarks', 'strategic insights',
                    'market trends', 'conclusion']):
                story.append(Paragraph(section, heading1_style))
            else:
                story.append(Paragraph(section, heading2_style))
            story.append(Spacer(1, 0.1*inch))
        else:  # This is body text
            # Split into paragraphs
            paragraphs = section.split('\n\n')
            for para in paragraphs:
                para = para.strip()
                if para:
                    # Check if it's a bullet point
                    if para.startswith('-') or para.startswith('•'):
                        story.append(Paragraph(para, bullet_style))
                    else:
                        story.append(Paragraph(para, body_style))
                    story.append(Spacer(1, 0.1*inch))

    # ===== DATA VISUALIZATIONS SECTION =====
    if chart_images:
        story.append(PageBreak())
        story.append(Paragraph("Data Visualizations & Charts", heading1_style))
        story.append(Spacer(1, 0.3*inch))

        for chart_title, img_buffer in chart_images:
            story.append(Paragraph(chart_title, heading2_style))
            story.append(Spacer(1, 0.15*inch))

            try:
                story.append(Image(img_buffer, width=6.5*inch, height=4.3*inch))
            except:
                story.append(Paragraph(f"[Chart: {chart_title}]", body_style))

            story.append(Spacer(1, 0.3*inch))

    # ===== KEY FACTS SECTION =====
    if extracted.get("key_facts"):
        story.append(PageBreak())
        story.append(Paragraph("Key Facts & Figures", heading1_style))
        story.append(Spacer(1, 0.2*inch))

        for i, fact in enumerate(extracted["key_facts"], 1):
            fact_style = ParagraphStyle(
                'FactStyle',
                parent=body_style,
                leftIndent=20,
                bulletText='→',
                bulletFontSize=12,
                bulletColor=colors.HexColor('#2E86AB')
            )
            story.append(Paragraph(f"<b>{i}.</b> {fact}", fact_style))
            story.append(Spacer(1, 0.08*inch))

    # ===== COMPANY DATA TABLE =====
    if companies_data and len(companies_data) >= 2:
        story.append(PageBreak())
        story.append(Paragraph("Detailed Company Comparison Table", heading1_style))
        story.append(Spacer(1, 0.2*inch))

        # Prepare table data
        table_data = [['Company', 'Funding\n(M USD)', 'Valuation\n(M USD)',
                       'Revenue\n(M USD)', 'Market\nShare %', 'Employees']]

        for company in companies_data[:10]:  # Top 10 companies
            row = [
                company.get("name", "N/A"),
                f"${company.get('funding_usd', 0)/1e6:,.0f}" if company.get('funding_usd') else "N/A",
                f"${company.get('valuation_usd', 0)/1e6:,.0f}" if company.get('valuation_usd') else "N/A",
                f"${company.get('revenue_usd', 0)/1e6:,.0f}" if company.get('revenue_usd') else "N/A",
                f"{company.get('market_share_percent', 0):.1f}%" if company.get('market_share_percent') else "N/A",
                f"{company.get('employee_count', 0):,}" if company.get('employee_count') else "N/A"
            ]
            table_data.append(row)

        # Create table
        table = Table(table_data, colWidths=[1.5*inch, 1*inch, 1*inch, 1*inch, 0.8*inch, 0.9*inch])
        table.setStyle(TableStyle([
            # Header styling
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#2E86AB')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, 0), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 10),
            ('BOTTOMPADDING', (0, 0), (-1, 0), 12),

            # Body styling
            ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
            ('TEXTCOLOR', (0, 1), (-1, -1), colors.black),
            ('ALIGN', (1, 1), (-1, -1), 'RIGHT'),
            ('ALIGN', (0, 1), (0, -1), 'LEFT'),
            ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
            ('FONTSIZE', (0, 1), (-1, -1), 9),
            ('TOPPADDING', (0, 1), (-1, -1), 6),
            ('BOTTOMPADDING', (0, 1), (-1, -1), 6),

            # Grid
            ('GRID', (0, 0), (-1, -1), 1, colors.black),
            ('LINEBELOW', (0, 0), (-1, 0), 2, colors.black),

            # Alternating row colors
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.lightgrey]),
        ]))

        story.append(table)
        story.append(Spacer(1, 0.3*inch))

    # ===== FINAL PAGE =====
    story.append(PageBreak())
    story.append(Spacer(1, 2*inch))

    final_note_style = ParagraphStyle(
        'FinalNote',
        parent=styles['Normal'],
        fontSize=11,
        textColor=colors.HexColor('#555555'),
        alignment=TA_CENTER,
        leading=16
    )

    story.append(Paragraph(
        "<b>End of Report</b><br/><br/>"
        "This comprehensive analysis was generated using advanced web research<br/>"
        "and data extraction techniques. All data points are sourced from<br/>"
        "publicly available information as of the report date.",
        final_note_style
    ))

    # Build PDF
    doc.build(story)

    # ===================== 9️⃣ OPEN IN BROWSER =====================
    abs_path = os.path.abspath(pdf_path)
    webbrowser.open(f"file:///{abs_path}")

    return f"""
✅ **ULTRA-COMPREHENSIVE REPORT GENERATED SUCCESSFULLY!**

📊 **Report Statistics:**
- Total Companies Analyzed: {len(companies_data)}
- Visualizations Created: {len(chart_images)}
- Key Facts Extracted: {len(extracted.get('key_facts', []))}
- Data Points: {len(extracted.get('numeric_insights', []))}

📥 **Download Link:**
http://localhost:8000/ai/insight/generated_report.pdf

🎨 **Features Included:**
✓ Professional formatting with colors
✓ Bold, colored section headers
✓ {len(chart_images)} detailed charts and visualizations
✓ Comprehensive competitive analysis
✓ Financial benchmarking tables
✓ Regional breakdowns
✓ Market projections
✓ Strategic recommendations

The report has been automatically opened in your browser!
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
