import os
import re
import logging
from datetime import date
from typing import List, Dict, Any

from dotenv import load_dotenv
from pydantic import BaseModel

from langchain.agents import create_agent
from langchain.tools import tool
from langchain_core.messages import HumanMessage
from langchain_tavily import TavilySearch
from langchain_openai import ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from langchain.agents.structured_output import ProviderStrategy
# =====================================================
# ENV
# =====================================================
load_dotenv(
    dotenv_path=os.path.join(os.path.dirname(__file__), "../../.env")
)

log = logging.getLogger(__name__)

# =====================================================
# LLM
# =====================================================
def get_llm():
    return ChatOpenAI(
        model="gpt-5",
        temperature=0,
    )

# =====================================================
# MODELS
# =====================================================
class NumericFact(BaseModel):
    label: str
    value: float
    unit: str
    source: str


class WebSummaryOutput(BaseModel):
    summary: str
    numeric_facts: List[NumericFact]

@tool
def web_search_and_summarize(question: str) -> WebSummaryOutput:
    """
    Performs a web search using Tavily and returns a single factual
    summary paragraph constructed deterministically from the results.

    No LLM. No prompt. No inference. No hallucination.
    """

    tavily = TavilySearch(
        topic="general",
        search_depth="advanced",
        time_range="year",
        include_raw_content=True,
        include_images=False,
    )

    results = tavily.run(question)

    extracted_sentences: List[str] = []

    for r in results.get("results", []):
        content = (r.get("content") or "").strip()
        if not content:
            continue

        # Split content into sentences
        sentences = re.split(r"(?<=[.!?])\s+", content)

        for s in sentences:
            # Keep sentences that contain numeric information or key entities
            if re.search(r"\d", s):
                extracted_sentences.append(s.strip())

    if not extracted_sentences:
        return WebSummaryOutput(
            summary="The provided web sources do not contain relevant factual information with numeric values for this question."
        )

    # Deduplicate sentences while preserving order
    seen = set()
    unique_sentences = []
    for s in extracted_sentences:
        if s not in seen:
            seen.add(s)
            unique_sentences.append(s)

    # Join into a single homogeneous paragraph
    summary = " ".join(unique_sentences)

    # Safety trim (avoid overly long output)
    summary = summary[:1200]

    return WebSummaryOutput(summary=summary)

# =====================================================
# TOOL 2 — VEGA-LITE (STRICTLY OPTIONAL)
# =====================================================


@tool
def plot_from_numeric_data(numeric_facts: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Generates a Vega-Lite JSON schema from numeric facts.
    Output MUST be Vega-Lite JSON ONLY.
    """

    llm = get_llm()
    vega_lite_schema = {
        "type": "object",
        "description": "Vega-Lite v6 schema",
        "properties": {
            "$schema": {
                "type": "string",
                "enum": ["https://vega.github.io/schema/vega-lite/v6.json"],
            },
            "data": {
                "type": "object",
                "properties": {
                    "values": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "additionalProperties": True,
                        },
                    }
                },
                "required": ["values"],
            },
            "mark": {"oneOf": [{"type": "string"}, {"type": "object"}]},
            "encoding": {
                "type": "object",
                "additionalProperties": True,
            },
        },
        "required": ["$schema", "data", "mark", "encoding"],
    }

    prompt = ChatPromptTemplate.from_messages(
        [
            (
                "system",
                """
You generate Vega-Lite v6 JSON schemas.

Rules:
- Output ONLY JSON
- NO explanations
- NO markdown
- Use the provided numeric data only
""",
            ),
            ("human", "Numeric facts:\n{data}"),
        ]
    )

    chain = (
        prompt
        | llm.with_response_format(
            ProviderStrategy(vega_lite_schema)
        )
    )

    result = chain.invoke({"data": numeric_facts})

    return result["structured_response"]

# =====================================================
# AGENT PROMPT (CRITICAL PART)
# =====================================================
agent_prompt = f"""
You are an autonomous and very expert web-search agent specialised in market and competitors analysis.

<Task>
Read the user's input very carefully and answer the user ONLY by calling tools.
You are NOT allowed to answer from prior knowledge.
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
- If visualization is requested, call plot_from_numeric_data second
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
    agent = create_agent(
        model=get_llm(),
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

    result = agent.invoke(
        {"messages": [HumanMessage(question)]}
    )

    if isinstance(result, dict):
        for key in ("output_text", "final"):
            if key in result:
                return result[key]

        if "messages" in result:
            return result["messages"][-1].content

    return result
