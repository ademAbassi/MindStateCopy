# ai/src/agents/insight_agent/agent.py

import os
import json
import logging
from dotenv import load_dotenv

from langchain_openai import ChatOpenAI
from langchain.tools import tool
from langchain_tavily import TavilySearch
from langchain.agents import create_agent
from langchain.messages import HumanMessage

# --- Import Shared Schema ---
from ai.src.agents.insight_agent.api.schemas.schemas import ChartSpec

# =====================================================
# ENV
# =====================================================
load_dotenv(
    dotenv_path=os.path.join(os.path.dirname(__file__), "../../.env")
)

log = logging.getLogger("insight_agent")


# =====================================================
# LLM
# =====================================================
def get_llm():
    return ChatOpenAI(
        model="gpt-4o-mini",
        temperature=0.0,
        streaming=False,
        openai_api_key=os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT"),
    )


# =====================================================
# TOOL 1 — WEB SEARCH + SUMMARY
# =====================================================
@tool
def web_search_and_summarize(query: str) -> str:
    """
    Performs a web search using Tavily and returns
    a concise factual summary containing numeric values.
    """

    tavily = TavilySearch(
        topic="general",
        search_depth="advanced",
        time_range="year",
        include_answer=False,
        include_raw_content=True,
        include_images=False,
    )

    results = tavily.run(query)

    raw_results = []
    if isinstance(results, dict) and "results" in results:
        raw_results = results["results"]
    elif isinstance(results, list):
        raw_results = results

    if not raw_results:
        return "No relevant web results were found."

    paragraphs = []
    for r in raw_results:
        content = (r.get("content") or "").strip()
        if content:
            paragraphs.append(content)

    combined_text = "\n\n".join(paragraphs)

    llm = get_llm()

    summary_prompt = f"""
    Summarize the following web content into ONE factual paragraph.

    STRICT NON-NEGOTIABLE RULES:
    - Use ONLY information explicitly stated in the provided web content
    - Include ONLY VERIFIED, HISTORICAL or CURRENT numeric values
    - DO NOT include forecasts, projections, or future estimates
    - Every numeric value MUST correspond to a real-world measurable fact
    - Prefer numbers that allow COMPARISON across companies

    CONTENT REQUIREMENTS:
    - Mention multiple competitors if present
    - Include numeric values such as:
      - funding amounts
      - valuation
      - revenue
      - number of employees
      - pricing
      - founding year
      or any other ones

    OUTPUT FORMAT:
    - ONE well-structured paragraph
    - Neutral, analytical tone


    CONTENT:
    {combined_text}
    """

    return llm.invoke(summary_prompt).content


# =====================================================
# TOOL 2 — PLOT GRAPHICS (UPDATED)
# =====================================================
@tool
def plot_from_numeric_data(text: str) -> str:
    """
    Analyzes summary text, extracts numeric comparisons, and returns
    a structured chart specification for Altair.
    """
    llm = get_llm()

    # We use .with_structured_output with the imported ChartSpec
    structured_llm = llm.with_structured_output(ChartSpec)

    extraction_prompt = f"""
    You are extracting data to build EXACTLY ONE chart.

    STEP 1 — THEME SELECTION (MANDATORY):
    - Identify ALL numeric themes present in the text (e.g. funding, revenue, employees, market share).
    - Select ONE and ONLY ONE dominant theme that allows the clearest comparison.
    - IGNORE all other themes completely.

    STEP 2 — DATA EXTRACTION:
    - Extract ONLY numeric values that belong to the selected theme.
    - Each value MUST appear explicitly and verbatim in the text.
    - DO NOT compute, infer, estimate, convert, or normalize values.
    - DO NOT mix different units or metrics.

    STEP 3 — CHART CONSTRUCTION:
    - Use:
      - bar → comparing companies/categories
      - line → evolution over time
      - pie → distribution / market share
    - Use ONE metric only.
    - One theme → one chart.

    STRICT RULES (NON-NEGOTIABLE):
    - If a numeric value is not explicitly present in the text → DO NOT use it.
    - If multiple themes are equally important → choose ONE and discard the rest.
    - The chart MUST represent a single coherent idea.

    TEXT (SOURCE OF TRUTH):
    {text}
    """

    result = structured_llm.invoke(extraction_prompt)

    # Return JSON string representation of the Pydantic model
    return result.model_dump_json()


# =====================================================
# AGENT PROMPT
# =====================================================
agent_prompt = f"""
You are an autonomous and very expert web-search agent specialised in market and competitors analysis.

<Task>
Read the user's input very carefully and answer the user ONLY by calling tools.
You are NOT allowed to answer from prior knowledge.
You must NOT format or combine tool outputs.
You must ONLY invoke tools.
Final formatting is handled externally.

</Task>

<Available Tools>

1. web_search_and_summarize

TOOL DEFINITION:
- Performs a web search using Tavily
- Uses ONLY up-to-date web sources 
- Extracts factual information with numeric values directly from web content
- Produces a SINGLE homogeneous summary paragraph
- Numeric values found in the sources (e.g. funding, revenue, percentages, dates or any other numeric values) are INCLUDED directly inside the summary text
- No inference, no guessing, no assumptions, no external knowledge

TOOL RULES (NON-NEGOTIABLE):
- The output is a summary of derived information with numeric values from web sources
- Facts and numbers MUST appear explicitly in the sources
- If the web sources do not contain relevant information, the tool returns an explicit failure message
- The tool already performs summarization — you MUST NOT rewrite or alter its output

TOOL OUTPUT FORMAT:
- A single summary paragraph as plain text


2. plot_from_numeric_data: only if the user asks for visualization or graphics.

TOOL DEFINITION:
- Extracts numeric values from the summary text
- Builds a structured data object for Altair
- Returns a JSON specification

You MUST call plot_from_numeric_data ONLY IF the user EXPLICITLY asks for:
- a plot
- a chart
- a graph
- a visualization / visualisation
- a Vega or Vega-Lite schema

If the user does NOT explicitly ask for visualization or graphics:
- plot_from_numeric_data is STRICTLY FORBIDDEN
</Available Tools>

<Execution Rules>
- ALWAYS call web_search_and_summarize first
- NEVER answer without calling web_search_and_summarize
- If visualization WAS requested:

- First call web_search_and_summarize
- Take the EXACT verbatim text returned by web_search_and_summarize
- Pass that text AS-IS as the `text` argument to plot_from_numeric_data
- plot_from_numeric_data MUST NOT receive:
  - the user question
  - a rewritten summary
  - inferred or regenerated content
</Execution Rules>

<Final Output Format>

IF visualization was NOT requested:
- Output EXACTLY the verbatim result returned by web_search_and_summarize

IF visualization WAS requested:
- Output EXACTLY in this order:

1) The verbatim output of web_search_and_summarize

2) A blank line

3) The exact sentence:
AND here is a downloadable chart generated with Altair

4) A blank line

5) The verbatim chart data returned by plot_from_numeric_data
No extra text is allowed.
</Final Output Format>
"""


# =====================================================
# AGENT FACTORY
# =====================================================
def get_insight_agent():
    llm = get_llm()

    agent = create_agent(
        model=llm,
        tools=[web_search_and_summarize, plot_from_numeric_data],
        system_prompt=agent_prompt,
    )

    agent.return_intermediate_steps = False
    return agent


# =====================================================
# ENTRY POINT
# =====================================================
def run_insight_agent(question: str):
    agent = get_insight_agent()
    result = agent.invoke({"messages": [HumanMessage(question)]})

    summary_output = None
    chart_data = None

    for m in result["messages"]:
        if m.type == "tool":
            if m.name == "web_search_and_summarize":
                summary_output = m.content
            elif m.name == "plot_from_numeric_data":
                chart_data = json.loads(m.content)

    if not summary_output:
        # Fallback if only one tool ran or something failed silently
        # usually LangGraph/LangChain handles this, but good safety net
        if isinstance(result.get("output"), str):
            summary_output = result["output"]
        else:
            raise ValueError("Missing summary output")

    return {
        "summary": summary_output,
        "chart_data": chart_data,
    }