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
import re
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
import html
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
       timeout=30   )

#llm = ChatGroq(
#    model="llama-3.3-70b-versatile",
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
    - Use 'generate_full_report'if the user requests a full analysis, deep research, or a complete report: 
→ Produce a high-quality report with charts, tables, and analysis with reliable information from the web searches.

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
- After generating a report or SWOT, always confirm to the user: "The report is ready. You can find it below."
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
                raw_text += f"\n--- SOURCE: {url} ---\n{content[:3000]}\n"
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
def generate_full_report(user_query: str) -> str:
    """
    Generates a comprehensive PDF report with interactive charts.
    Uses web research and existing visualization tools.
    """

    # ===================== 1️⃣ TITLE & MARKET CONTEXT =====================
    title_prompt = f"Convert this to a professional report title (max 10 words): {user_query}"
    report_title = llm.invoke(title_prompt).content.strip()

    market_prompt = f"Extract the SPECIFIC topic/niche from: {user_query} (e.g., 'Generative AI LLMs' instead of 'AI', 'Electric Trucks' instead of 'Vehicles')"
    market_name = llm.invoke(market_prompt).content.strip()

    # ===================== 2️⃣ SEARCH PLANNING =====================
    # ===================== 2️⃣ SEARCH PLANNING =====================
    planning_prompt = f"""
Generate 20 HIGHLY SPECIFIC search queries for this request: "{user_query}"

CRITICAL INSTRUCTIONS:
1. **Target Specific Companies**: If the user mentions a known entity (e.g., OpenAI, Tesla), your queries MUST name its direct rivals (e.g., 'OpenAI vs Anthropic revenue 2024', 'Tesla vs BYD market share 2025').
2. **Avoid Generic Queries**: Do NOT ask for "Global Market Size" unless the user asked for it. Focus on the specific niche.
3. **Get Hard Numbers**: Ask for "revenue", "valuation", "funding", "pricing", "users" specifically.
4. **Use Recent Years**: explicit "2024" or "2025" in every query.



Return JSON: {{"search_queries": ["query1", "query2", ...]}}
"""
    try:
        content = llm.invoke(planning_prompt).content.strip()
        # Clean markdown code blocks if present
        if "```" in content:
            content = content.replace("```json", "").replace("```", "")
        plan = json.loads(content)
        search_queries = plan["search_queries"]
    except Exception as e:
        print(f"⚠️ Planning failed: {e}. Using defaults.")
        search_queries = [
            f"{user_query} market statistics 2024",
            f"{user_query} competitors revenue and funding",
            f"{user_query} industry growth report",
            f"top companies in {market_name} market share",
            f"{user_query} trends and forecast 2025",
            f"{user_query} analysis report",
            f"{user_query} latest news and data",
            f"{user_query} market size stats",
            f"{user_query} overview",
            f"{market_name} global market data"
        ]

    # ===================== 3️⃣ WEB RESEARCH =====================
    tavily = TavilySearch(search_depth="advanced", include_raw_content=True, max_results=20)
    raw_web_texts = []

    print(f"🔍 Researching: {market_name}")
    # Use more queries to ensure we get data
    for i, query in enumerate(search_queries[:10], 1):
        try:
            print(f"  [{i}/10] {query}")
            result = tavily.invoke({"query": query})
            if isinstance(result, dict) and "results" in result:
                for res in result["results"]:
                    if res.get("raw_content"):
                        raw_web_texts.append(res["raw_content"])
        except Exception as e:
            print(f"  ⚠️ {e}")

    web_corpus = "\n\n".join(raw_web_texts)[:15000]
    if not web_corpus.strip():
        return f"❌ No data found for '{market_name}'"

    # ===================== 4️⃣ DATA EXTRACTION =====================
    extraction_prompt = f"""
Analyze the provided text and extract specific structured data. 
Valid JSON is REQUIRED.

TARGETS:
1. Companies: Look for names like Anthropic, Cohere, Google DeepMind, OpenAI, Mistral, Meta, etc.
2. Metrics: Revenue ($), Funding ($), Valuation ($), Market Share (%).
3. Years: prefer 2024/2025 data.

TEXT:
{web_corpus}

RETURN JSON STRUCTURE:
{{
  "companies": [
    {{"name": "Company Name", "funding_usd": 123000000, "revenue_usd": 500000000, "valuation_usd": 1000000000, "market_share_percent": 15.5}}
  ],
  "market_metrics": {{"total_market_size_usd": 5000000000, "growth_rate_percent": 12.5, "projected_size_2027": 8000000000}},
  "timeline_data": [{{"year": 2023, "value": 100}}, {{"year": 2024, "value": 120}}],
  "regional_breakdown": [{{"region": "North America", "market_size_usd": 2000000000}}],
  "key_facts": ["fact 1", "fact 2"]
}}

IMPORTANT: 
- **AGGRESSIVELY HUNT FOR NUMBERS**: If text says "valuation of $300 billion", you MUST return 300000000000.
- If text says "$13 billion revenue", return 13000000000.
- If text says "800 million users", extract it.
- **NEVER return 0** if *any* estimate exists in the text. Use the most recent year found.
- **ESTIMATE** if exact numbers aren't found but ranges are given.

OUTPUT FORMAT:
Return ONLY valid JSON. No markdown formatting, no "Here is the JSON", no backticks. Start with {{ and end with }}.
"""
    try:
        content = llm.invoke(extraction_prompt).content.strip()
        # Robust parsing: find the first { and last }
        start_idx = content.find('{')
        end_idx = content.rfind('}') + 1
        if start_idx != -1 and end_idx != -1:
            json_str = content[start_idx:end_idx]
            extracted = json.loads(json_str)
        else:
             # Fallback: try removing backticks if regex failed (though find should catch it)
             if "```" in content:
                content = content.replace("```json", "").replace("```", "")
             extracted = json.loads(content)

        print(f"DEBUG: Extracted Data: {json.dumps(extracted, indent=2)}")
    except Exception as e:
        print(f"⚠️ Extraction failed: {e}")
        extracted = {"companies": [], "market_metrics": {}, "timeline_data": [], "regional_breakdown": [],
                     "key_facts": []}

    # ===================== 5️⃣ GENERATE ANALYSIS =====================
    analysis_prompt = f"""
Write a COMPREHENSIVE, IN-DEPTH Market Analysis Report for: "{user_query}"

GOAL: Provide a "Big 4" consulting style report (like McKinsey/Deloitte).
The report must be extremely detailed, strictly relevant to the query, and dense with data.

SOURCES (Use these facts strictly):
{web_corpus[:]}

DATA SUMMARY:
{json.dumps(extracted, indent=2)}

INSTRUCTIONS (Be Verbose and Detailed):

1. **Introduction**
   - Write 4-5 full paragraphs.
   - Synthesize the entire landscape.
   - Include total market value, CAGR, and top 3 dominators with their hard stats.

2. **Market Overview & Dynamics**
   - Write 5-6 paragraphs.
   - Detail market drivers, restraints, and opportunities.
   - Analyze the specific niche asked in "{user_query}".
   - Provide regional dominance nuances (North America vs APAC vs EU).

3. **In-Depth Competitive Analysis**
   - Write 6+ paragraphs.
   - Compare companies HEAD-TO-HEAD (e.g., "Company X vs Company Y").
   - Analyze their Technology Stacks, Pricing Models, and Go-to-Market strategies.
   - Use the extracted financial data to contrast their scale.

4. **Key Players Deep-Dive**
   - For EACH top player (minimum 3), write a dedicated subsection.
   - Include: Recent Developments, Strategic Partnerships, Product Portfolio, and Financial Health.
   - Do NOT just list them; analyze their specific threat level to each other.

5. **Future Trends & Outlook**
   - Write 5 paragraphs on "What's Next" for 2025-2027.
   - Focus on Emerging Technologies and Regulatory impacts relevant to "{user_query}".

6. **Strategic Recommendations**
   - Provide 10 actionable and highly specific recommendations.
   - Format them as a single numbered list (1., 2., 3., ...).
   - Each recommendation must be a standalone block with its numbering.
   - Justify each recommendation with data from the research.

7. **Summary**
   - Provide a concise summary of the key findings in 3 paragraphs.

8. **Conclusion**
   - Provide a final concluding thought on the market's trajectory and potential.

RULES:
- **NO FLUFF**: Every sentence must add value or data.
- **NO GENERALITIES**: Do not say "The market is growing"; say "The market is growing at 12% CAGR driven by..."
- **STRICT RELEVANCE**: If the user asked for "OpenAI Competitors", every section must tie back to OpenAI's position.
- Format EACH main section using this specific marker: [SECTION: Section Name]
- Do NOT use Markdown headers like # or ## for main section titles.
"""
    analysis_text = llm.invoke(analysis_prompt).content

    # ===================== 6️⃣ GENERATE CHARTS USING EXISTING TOOL =====================
    chart_files = []
    companies = extracted.get("companies", [])

    # Chart 1: Funding
    funding_data = [{"name": c["name"], "funding": c.get("funding_usd", 0) / 1e6} for c in companies if c.get("funding_usd")]
    print(f"DEBUG: Funding Data Count: {len(funding_data)}")
    if len(funding_data) >= 1:
        try:
            plt.figure(figsize=(8, 4))
            df = pd.DataFrame(funding_data)
            plt.barh(df['name'], df['funding'], color='skyblue')
            plt.title('Company Funding Comparison')
            plt.xlabel('Funding (M USD)')
            plt.tight_layout()
            plt.savefig('chart_1_funding.png')
            plt.close()

            # Insight
            top_fund = max(funding_data, key=lambda x: x['funding'])
            total_fund = sum(d['funding'] for d in funding_data)
            insight = (
                f"<b>Observation:</b> {top_fund['name']} has secured the highest funding at ${top_fund['funding']:.1f}M, "
                f"representing {(top_fund['funding']/total_fund)*100:.0f}% of the total funding pool tracked.<br>"
                f"<b>Interpretation:</b> The significant capital inflow suggests strong investor confidence and a resource advantage for R&D scaling.<br>"
                f"<b>Conclusion:</b> This financial runway positions {top_fund['name']} to lead in expensive capability development."
            )
            chart_files.append(('Funding Comparison', 'chart_1_funding.png', insight))
        except Exception as e:
            print(f"Error generating funding chart: {e}")

            print(f"Error generating funding chart: {e}")

    # Chart 2: Revenue
    revenue_data = [{"name": c["name"], "revenue": c.get("revenue_usd", 0) / 1e6} for c in companies if c.get("revenue_usd")]
    print(f"DEBUG: Revenue Data Count: {len(revenue_data)}")
    if len(revenue_data) >= 1:
        try:
            plt.figure(figsize=(8, 4))
            df = pd.DataFrame(revenue_data)
            plt.barh(df['name'], df['revenue'], color='salmon')
            plt.title('Company Revenue Comparison')
            plt.xlabel('Revenue (M USD)')
            plt.tight_layout()
            plt.savefig('chart_2_revenue.png')
            plt.close()

            # Insight
            top_rev = max(revenue_data, key=lambda x: x['revenue'])
            avg_rev = sum(d['revenue'] for d in revenue_data) / len(revenue_data)
            insight = (
                f"<b>Observation:</b> {top_rev['name']} reports the highest revenue at ${top_rev['revenue']:.1f}M, "
                f"surpassing the group average of ${avg_rev:.1f}M.<br>"
                f"<b>Interpretation:</b> The revenue gap indicates superior commercialization and market adoption relative to peers.<br>"
                f"<b>Conclusion:</b> {top_rev['name']} has successfully transitioned from development to monetization excellence."
            )
            chart_files.append(('Revenue Comparison', 'chart_2_revenue.png', insight))
        except Exception as e:
            print(f"Error generating revenue chart: {e}")

    # Chart 3: Market Share
    share_data = [{"name": c["name"], "share": c.get("market_share_percent", 0)} for c in companies if c.get("market_share_percent")]
    print(f"DEBUG: Share Data Count: {len(share_data)}")
    if len(share_data) >= 1:
        try:
            plt.figure(figsize=(6, 4))
            df = pd.DataFrame(share_data)
            plt.pie(df['share'], labels=df['name'], autopct='%1.1f%%', startangle=90)
            plt.title('Market Share Distribution')
            plt.axis('equal')
            plt.tight_layout()
            plt.savefig('chart_3_market_share.png')
            plt.close()

            # Insight
            top_share = max(share_data, key=lambda x: x['share'])
            top_3_share = sum(sorted([d['share'] for d in share_data], reverse=True)[:3])
            insight = (
                f"<b>Observation:</b> {top_share['name']} holds the dominant share at {top_share['share']}%. "
                f"The top 3 players combined control {top_3_share}% of the market.<br>"
                f"<b>Interpretation:</b> The market is highly consolidated, with clear leaders dictating standards and pricing.<br>"
                f"<b>Conclusion:</b> New entrants must target niche segments or disrupt via innovation to gain ground."
            )
            chart_files.append(('Market Share', 'chart_3_market_share.png', insight))
        except Exception as e:
            print(f"Error generating share chart: {e}")

    # Chart 4: Timeline
    timeline = extracted.get("timeline_data", [])
    print(f"DEBUG: Timeline Data Count: {len(timeline)}")
    if len(timeline) >= 2:
        try:
            timeline_data = [{"year": t["year"], "value": t.get("value", 0)} for t in sorted(timeline, key=lambda x: x["year"])]
            plt.figure(figsize=(8, 4))
            df = pd.DataFrame(timeline_data)
            plt.plot(df['year'], df['value'], marker='o', linestyle='-')
            plt.title('Market Evolution Over Time')
            plt.ylabel('Market Size')
            plt.grid(True)
            plt.tight_layout()
            plt.savefig('chart_4_timeline.png')
            plt.close()

            # Insight
            start_val = timeline_data[0]['value']
            end_val = timeline_data[-1]['value']
            growth = ((end_val - start_val) / start_val) * 100 if start_val else 0
            trend = "growth" if end_val > start_val else "decline"
            insight = (
                f"<b>Observation:</b> The market evolved from {start_val} in {timeline_data[0]['year']} "
                f"to {end_val} in {timeline_data[-1]['year']}, a change of {growth:.1f}%.<br>"
                f"<b>Interpretation:</b> This steady {trend} trajectory reflects increasing adoption and expanding use cases.<br>"
                f"<b>Conclusion:</b> Stakeholders should plan for continued expansion and resource allocation to capture this growth."
            )
            chart_files.append(('Market Evolution', 'chart_4_timeline.png', insight))
        except Exception as e:
            print(f"Error generating timeline chart: {e}")

    # Chart 5: Regional
    regional = extracted.get("regional_breakdown", [])
    print(f"DEBUG: Regional Data Count: {len(regional)}")
    if len(regional) >= 2:
        try:
            regional_data = [{"region": r["region"], "size": r.get("market_size_usd", 0) / 1e6} for r in regional]
            plt.figure(figsize=(8, 4))
            df = pd.DataFrame(regional_data)
            plt.barh(df['region'], df['size'], color='teal')
            plt.title('Regional Market Distribution')
            plt.xlabel('Market Size (M USD)')
            plt.tight_layout()
            plt.savefig('chart_5_regional.png')
            plt.close()

            # Insight
            top_reg = max(regional_data, key=lambda x: x['size'])
            insight = (
                f"<b>Observation:</b> {top_reg['region']} represents the largest market segment at ${top_reg['size']:.1f}M.<br>"
                f"<b>Interpretation:</b> This regional dominance highlights specific economic or technological adoption drivers in that area.<br>"
                f"<b>Conclusion:</b> Global strategies must prioritize {top_reg['region']} for immediate revenue impact."
            )
            chart_files.append(('Regional Analysis', 'chart_5_regional.png', insight))
        except Exception as e:
            print(f"Error generating regional chart: {e}")

    # Chart 6: Valuation
    valuation_data = [{"name": c["name"], "valuation": c.get("valuation_usd", 0) / 1e9} for c in companies if c.get("valuation_usd")]
    print(f"DEBUG: Valuation Data Count: {len(valuation_data)}")
    if len(valuation_data) >= 1:
        try:
            plt.figure(figsize=(8, 4))
            df = pd.DataFrame(valuation_data)
            plt.barh(df['name'], df['valuation'], color='purple')
            plt.title('Company Valuation Comparison')
            plt.xlabel('Valuation (B USD)')
            plt.tight_layout()
            plt.savefig('chart_6_valuation.png')
            plt.close()

            # Insight
            top_val = max(valuation_data, key=lambda x: x['valuation'])
            insight = (
                f"<b>Observation:</b> {top_val['name']} commands the highest valuation at ${top_val['valuation']:.1f}B.<br>"
                f"<b>Interpretation:</b> Investors are pricing in massive future potential, possibly expecting this player to define the category.<br>"
                f"<b>Conclusion:</b> {top_val['name']} is the current benchmark for market value and expectations."
            )
            chart_files.append(('Valuation Comparison', 'chart_6_valuation.png', insight))
        except Exception as e:
            print(f"Error generating valuation chart: {e}")

    print(f"✅ Generated {len(chart_files)} charts")

    # ===================== 7️⃣ CREATE HTML REPORT =====================
    print(f"✅ Generating HTML report...")

    # Map charts to sections
    chart_map = {
        "Competitive": ["Funding Comparison", "Revenue Comparison", "Market Share"],
        "Player": ["Valuation Comparison"],
        "Overview": ["Market Evolution", "Regional Analysis"],
        "Technology": ["Market Evolution"],
        "Trends": ["Market Evolution", "Regional Analysis"],
        "Future": ["Market Evolution"],
        "Strategic Recommendations": ["Valuation Comparison"],
        "Introduction": ["Market Evolution"]
    }

    # helper to format sections and inject charts
    def format_to_html(text, chart_files):
        html_parts = []
        
        # Split by [SECTION: Section Name] marker
        sections_raw = re.split(r'\[SECTION:\s*(.*?)\]', text)
        
        # Create dictionary of available charts
        chart_dict = {title: (fname, insight) for title, fname, insight in chart_files}

        # sections_raw will have: [intro_text_before_marker, "Introduction", "intro_content", "Market Overview", "overview_content", ...]
        # We skip the first element if it's empty pre-marker fluff
        start_idx = 1 if len(sections_raw) > 1 else 0
        
        for i in range(start_idx, len(sections_raw), 2):
            if i + 1 >= len(sections_raw): break
            
            header = sections_raw[i].strip()
            content = sections_raw[i+1].strip()
            
            # Clean header: remove any stray # or *
            header = re.sub(r'[#\*]', '', header).strip()
            
            html_parts.append(f'<div class="section"><h2>{header}</h2><div class="content">')
            
            # FORMAT CONTENT
            content_html = content.replace("\n\n", "<p>").replace("\n", "<br>")

            # Clean up stray # markers from content headers
            content_html = re.sub(r'#+\s*(.*?)(<br>|$)', r'<h3>\1</h3>', content_html)
            
            # Bold within content (Safer regex)
            # content_html = re.sub(r'\*\*(.*?)\*\*', r'<b>\1</b>', content_html)

            if "- " in content_html or re.search(r'\d+\. ', content_html):
                lines = content_html.split("<br>")
                new_lines = []
                in_bullet_list = False
                in_numbered_list = False
                
                for j, line in enumerate(lines):
                    clean_line = line.strip()
                    if clean_line.startswith("-"):
                        if in_numbered_list:
                            new_lines.append("</ol>")
                            in_numbered_list = False
                        if not in_bullet_list:
                            new_lines.append("<ul>")
                            in_bullet_list = True
                        new_lines.append(f"<li>{clean_line[1:].strip()}</li>")
                    elif re.match(r'^\d+\.\s', clean_line):
                        if in_bullet_list:
                            new_lines.append("</ul>")
                            in_bullet_list = False
                        if not in_numbered_list:
                            new_lines.append("<ol>")
                            in_numbered_list = True
                        match = re.match(r'^\d+\.\s+(.*)', clean_line)
                        item_content = match.group(1) if match else clean_line
                        new_lines.append(f"<li>{item_content}</li>")
                    else:
                        if in_bullet_list:
                            new_lines.append("</ul>")
                            in_bullet_list = False
                        if in_numbered_list:
                            new_lines.append("</ol>")
                            in_numbered_list = False
                        new_lines.append(line)
                        if j < len(lines) - 1:
                            new_lines.append("<br>")
                            
                if in_bullet_list: new_lines.append("</ul>")
                if in_numbered_list: new_lines.append("</ol>")
                content_html = "".join(new_lines)

            html_parts.append(content_html)

            # INJECT CHARTS (Match header to chart map)
            injected_any = False
            for key, titles in chart_map.items():
                if key.lower() in header.lower():
                    html_parts.append('<div class="grid-container">')
                    for t in titles:
                        if t in chart_dict:
                            fname, insight = chart_dict[t]
                            fname = os.path.basename(fname)
                            html_parts.append(f'''
                            <div class="chart-card">
                                <h3>{t}</h3>
                                <img src="{fname}" alt="{t}" style="max-width:100%; height:auto;">
                                <div style="margin-top:15px; padding:15px; background:#f1f5f9; border-radius:8px; border-left: 4px solid #3b82f6;">
                                    {insight}
                                </div>
                            </div>
                            ''')
                            del chart_dict[t]
                    html_parts.append('</div>')

            html_parts.append('</div></div>')

        # Append remaining charts if any
        if chart_dict:
            html_parts.append('<div class="section"><h2>Data Gallery</h2><div class="grid-container">')
            for t, (fname, insight) in chart_dict.items():
                fname = os.path.basename(fname)
                html_parts.append(f'''
                <div class="chart-card">
                    <h3>{t}</h3>
                    <img src="{fname}" alt="{t}" style="max-width:100%; height:auto;">
                    <div style="margin-top:15px; padding:15px; background:#f1f5f9; border-radius:8px; border-left: 4px solid #3b82f6;">
                        {insight}
                    </div>
                </div>
                ''')
            html_parts.append('</div></div>')

        return "\n".join(html_parts)

    content_html = format_to_html(analysis_text, chart_files)

    # Prepare data metrics HTML
    metrics_html = ""
    if "market_metrics" in extracted:
         mm = extracted["market_metrics"]
         if "total_market_size_usd" in mm and mm["total_market_size_usd"] is not None and mm["total_market_size_usd"] > 0:
             val = mm["total_market_size_usd"]
             metrics_html += f'<div class="metric-card"><div class="key-stat">${val/1e9:.1f}B</div><div class="stat-label">Market Size</div></div>'
         if "growth_rate_percent" in mm and mm["growth_rate_percent"] is not None and mm["growth_rate_percent"] > 0:
             val = mm["growth_rate_percent"]
             metrics_html += f'<div class="metric-card"><div class="key-stat">{val}%</div><div class="stat-label">Growth Rate</div></div>'
         if "projected_size_2027" in mm and mm["projected_size_2027"] is not None and mm["projected_size_2027"] > 0:
             val = mm["projected_size_2027"]
             metrics_html += f'<div class="metric-card"><div class="key-stat">${val/1e9:.1f}B</div><div class="stat-label">2027 Projected</div></div>'

    # Load Template
    template_path = os.path.join(os.path.dirname(__file__), "report_template.html")
    try:
        with open(template_path, "r", encoding="utf-8") as f:
            template = f.read()

        final_html = template.replace("{{REPORT_TITLE}}", report_title)\
                             .replace("{{MARKET_NAME}}", market_name)\
                             .replace("{{DATE}}", TODAY)\
                             .replace("{{METRICS_HTML}}", metrics_html)\
                             .replace("{{METRICS_HTML}}", metrics_html)\
                             .replace("{{CHARTS_HTML}}", "")\
                             .replace("{{CONTENT_HTML}}", content_html)

        output_file = "generated_report.html"
        with open(output_file, "w", encoding="utf-8") as f:
            f.write(final_html)

        webbrowser.open(f"file:///{os.path.abspath(output_file)}")

        return f"""
✅ **The report is ready!**

📊 **Statistics:**
- Companies: {len(companies)}
- Charts: {len(chart_files)}
- Facts: {len(extracted.get('key_facts', []))}

📂 **Files:**
- Report: {output_file}
- Charts: {', '.join([f[1] for f in chart_files])}

The report has been opened in your browser!
"""
    except Exception as e:
        return f"Error building HTML report: {e}"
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
