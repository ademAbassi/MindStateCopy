# ai/src/agents/insight_agent/agent/agent.py
from langchain.agents import create_agent

from ..agent.llm_client import streaming_llm
from ..agent.prompts import SYSTEM_PROMPT
from ..streaming import streaming

from ..tools.charts import show_graph, run_altair_code, show_graphics
from ..tools.report import generate_full_report
from ..tools.scraper import list_altair_examples, get_altair_chart_code, scrape_website
from ..tools.swot import generate_swot
from ..tools.web_search import web_search
from ..utils.logger import log


def create_insight_agent():
    """
    Creates and returns the Insight Agent with all tools configured.
    
    Returns:
        The configured LangChain agent ready for execution.
    """
    tools = [
        web_search,
        list_altair_examples,
        get_altair_chart_code,
        scrape_website,
        show_graph,
        show_graphics,
        run_altair_code,
        generate_swot,
        generate_full_report,
    ]

    agent = create_agent(
        model=streaming_llm,
        tools=tools,
        system_prompt=SYSTEM_PROMPT,
    )

    log.info("Insight Agent created with %d tools", len(tools))
    return agent


def run_insight_agent(question: str, emit=None):
    """
    Runs the Insight Agent fully autonomously.
    The agent decides which tools to trigger and executes them.
    Streaming is handled internally by streaming.py.
    
    Args:
        question: The user's question or research topic.
        emit: Optional callback for emitting events (unused, kept for API compatibility).
    
    Returns:
        Generator yielding SSE-formatted response chunks.
    """

    log.info("Running Insight Agent for question: %s", question[:100])
    
    agent = create_insight_agent()
    messages = [{"role": "user", "content": question}]
    
    return streaming(agent=agent, messages=messages)
