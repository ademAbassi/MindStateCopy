import os
import json
import logging
from datetime import date
from typing import List

from dotenv import load_dotenv

from langchain_openai import ChatOpenAI
from langchain.tools import tool
from langchain_tavily import TavilySearch
from langchain.agents import create_agent
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import PydanticOutputParser

from pydantic import BaseModel, Field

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
# TOOL 1 — WEB SEARCH + SUMMARY (NO PROMPT)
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
            paragraphs.append(content[:1200])

    combined_text = "\n\n".join(paragraphs)

    llm = get_llm()

    summary_prompt = f"""
Summarize the following web content into ONE factual paragraph.

STRICT RULES:
- Use ONLY the provided content
- INCLUDE numeric values (dates, percentages, prices, counts, or any numeric values present in the web search)
- Do NOT speculate
- give a good , well structured , comprehensible output summary with many, comparative numeric values in it

CONTENT:
{combined_text}
"""

    return llm.invoke(summary_prompt).content



# =====================================================
# TOOL 2 — PLOT GRAPHICS (VEGA-LITE)
# =====================================================

class ChartValue(BaseModel):
    label: str = Field(..., description="Category or label")
    value: float = Field(..., description="Numeric value")


class ChartData(BaseModel):
    title: str = Field(..., description="Chart title")
    unit: str = Field(..., description="Unit of measurement (%, USD, users, etc.)")
    values: List[ChartValue]

@tool
def plot_from_numeric_data(text: str) -> dict:
    """
    Generates a Vega-Lite JSON schema for visualization
    using ONLY numeric data present in the input text.
    """

    llm = get_llm()

    parser = PydanticOutputParser(pydantic_object=ChartData)

    extraction_prompt = f"""
You must extract numeric data and return VALID JSON ONLY.

STRICT OUTPUT RULES:
- Output MUST be valid JSON
- Output MUST match the provided schema exactly
- Do NOT add explanations
- Do NOT add markdown

DATA EXTRACTION RULES:
- Use ONLY numbers explicitly present in the text
- Do NOT invent values
- Do NOT infer missing values
- If data is insufficient, mention it

TEXT:
{text}

{parser.get_format_instructions()}
"""


    raw = llm.invoke(extraction_prompt).content
    structured: ChartData = parser.parse(raw)

    vega_lite_spec = {
        "$schema": "https://vega.github.io/schema/vega-lite/v5.json",
        "title": structured.title,
        "data": {
            "values": [
                {"label": v.label, "value": v.value}
                for v in structured.values
            ]
        },
        "mark": {"type": "bar"},
        "encoding": {
            "x": {
                "field": "label",
                "type": "nominal",
                "title": ""
            },
            "y": {
                "field": "value",
                "type": "quantitative",
                "title": structured.unit
            }
        }
    }

    return vega_lite_spec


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
- Generates a Vega-Lite JSON schema for visualization
- Accepts ONLY numeric data already returned by tools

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
and here is a json schema of a vega lite chart for better visualisation

4) A blank line

5) The verbatim Vega-Lite JSON returned by plot_from_numeric_data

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
from langchain.messages import HumanMessage

def run_insight_agent(question: str):
    agent = get_insight_agent()
    result = agent.invoke({"messages": [HumanMessage(question)]})

    if not isinstance(result, dict) or "messages" not in result:
        raise ValueError(f"Unexpected agent result format: {result}")

    summary_output = None
    chart_output = None

    for m in result["messages"]:
        if m.type == "tool":
            if m.name == "web_search_and_summarize":
                summary_output = m.content
            elif m.name == "plot_from_numeric_data":
                chart_output = m.content

    if summary_output and not chart_output:
        return summary_output

    if summary_output and chart_output:
        return (
                summary_output
                + "\n\n"
                + "and here is a json schema of a vega lite chart for better visualisation"
                + "\n\n"
                + chart_output
        )

    raise ValueError("Required tool outputs missing")
