#ai/src/agents/qa_automation/v1/agent/llm_agent.py
from langchain.agents import create_agent

from .openai_client import llm
from .prompts import SYSTEM_PROMPT
from ..utils.logger import log

from ..tools.test_case_generator_tool import test_case_generator_tool
from ..tools.selenium_code_generator_tool import selenium_code_generator_tool
from ..tools.web_scraper_tool import fetch_rendered_html_tool
from ..tools.execute_selenium_code_tool import execute_selenium_code_tool


def create_qa_agent():

    tools = [
        fetch_rendered_html_tool,
        test_case_generator_tool,
        selenium_code_generator_tool,
        execute_selenium_code_tool,
    ]

    agent = create_agent(
        model=llm,
        tools=tools,
        system_prompt=SYSTEM_PROMPT
    )

    log.info("[LLM_AGENT] Agent created successfully")
    return agent


def run_agent(agent, messages):
    log.debug(f"[LLM_AGENT] Invoking agent - message_count: {len(messages)}")
    result = agent.invoke({"messages": messages})
    log.debug("[LLM_AGENT] Agent invocation complete")
    return result
