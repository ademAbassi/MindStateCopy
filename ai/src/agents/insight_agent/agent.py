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
- INCLUDE numeric values (dates, percentages, prices, counts)
- Do NOT speculate
- Do NOT add conclusions

CONTENT:
{combined_text}
"""

    return llm.invoke(summary_prompt).content


# =====================================================
# STRUCTURED DATA MODEL FOR PLOTTING
# =====================================================
class NumericPoint(BaseModel):
    label: str = Field(description="Entity or category name")
    value: float = Field(description="Numeric value")

class ChartData(BaseModel):
    title: str
    unit: str
    values: List[NumericPoint]

# =====================================================
# TOOL 2 — PLOT GRAPHICS (VEGA-LITE)
# =====================================================
@tool
def plot_graphics(text: str) -> str:
    """
    Extracts numeric values from text and produces
    a Vega-Lite chart specification.
    """

    parser = PydanticOutputParser(pydantic_object=ChartData)
    llm = get_llm()

    extraction_prompt = f"""
Extract numeric values from the text below and structure them.

TEXT:
{text}

{parser.get_format_instructions()}
"""

    structured = parser.parse(llm.invoke(extraction_prompt).content)

    vega_lite_spec = {
        "$schema": "https://vega.github.io/schema/vega-lite/v5.json",
        "title": structured.title,
        "data": {
            "values": [
                {"label": p.label, "value": p.value}
                for p in structured.values
            ]
        },
        "mark": "bar",
        "encoding": {
            "x": {"field": "label", "type": "nominal", "title": ""},
            "y": {"field": "value", "type": "quantitative", "title": structured.unit},
        }
    }

    return json.dumps(vega_lite_spec, indent=2)


# =====================================================
# SINGLE AGENT PROMPT (ONLY PROMPT IN SYSTEM)
# =====================================================
AGENT_PROMPT = f"""
You are a web research agent operating in a STRICT evidence-only mode.
For context, today’s date is {date.today()}.

<Task>
Your sole responsibility is to answer the user’s question by calling the
`web_search_and_summarize` tool.

If numeric values are present, you MAY call `plot_graphics`.

You MUST NOT answer the question yourself.
You MUST return tool output verbatim.
</Task>

<Available Tools>
You have access to TWO tools:
1. web_search_and_summarize
2. plot_graphics
</Available Tools>

<Decision Rules>
- Always call web_search_and_summarize first
- Call plot_graphics ONLY if numeric values exist
- Never modify tool outputs
</Decision Rules>

<Hard Limits>
- Maximum tool calls: 2
- No retries
</Hard Limits>

<Output Rules>
- Output MUST be EXACT tool output
- No commentary
</Output Rules>

<Failure Conditions>
- No memory usage
- No reasoning
- No enrichment
</Failure Conditions>

When the tool returns a response, return it and STOP.
"""

# =====================================================
# AGENT FACTORY
# =====================================================
def get_insight_agent():
    llm = get_llm()

    agent = create_agent(
        model=llm,
        tools=[web_search_and_summarize, plot_graphics],
        system_prompt=AGENT_PROMPT,
    )

    agent.return_intermediate_steps = False
    return agent

# =====================================================
# ENTRY POINT
# =====================================================
from langchain.messages import HumanMessage

def run_insight_agent(question: str) -> str:
    agent = get_insight_agent()

    result = agent.invoke({"messages": [HumanMessage(question)]})

    if isinstance(result, dict):
        for key in ["output_text", "final"]:
            if key in result:
                return result[key]

        if "messages" in result:
            for m in reversed(result["messages"]):
                if m.type == "tool":
                    return m.content
            return result["messages"][-1].content

    if hasattr(result, "content"):
        return result.content

    raise ValueError(f"Unexpected agent result format: {result}")
