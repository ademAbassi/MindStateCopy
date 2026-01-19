# ai/src/agents/insight_agent/agent/agent.py
"""Insight Agent orchestration - agent creation and execution."""

from langchain.agents import create_agent

from ai.src.agents.insight_agent.agent.llm_client import streaming_llm
from ai.src.agents.insight_agent.agent.prompts import SYSTEM_PROMPT
from ai.src.agents.insight_agent.tools import (
    web_search,
    list_altair_examples,
    get_altair_chart_code,
    scrape_website,
    show_graph,
    run_altair_code,
    generate_swot,
    generate_full_report,
)
from ai.src.agents.insight_agent.utils.logger import log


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
    from ai.src.agents.insight_agent.streaming import streaming

    log.info("Running Insight Agent for question: %s", question[:100])
    
    agent = create_insight_agent()
    messages = [{"role": "user", "content": question}]
    
    return streaming(agent=agent, messages=messages)


# Create a default agent instance for backward compatibility
agent = create_insight_agent()
