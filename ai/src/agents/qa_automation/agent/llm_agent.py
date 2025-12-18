#ai/src/agent/agent/llm_agent.py
from langchain.agents import create_agent

from ..agent.openai_client import llm
from ..agent.prompts import SYSTEM_PROMPT

from ..tools.test_case_generator_tool import test_case_generator_tool
from ..tools.selenium_code_generator_tool import selenium_code_generator_tool
from ..tools.web_scraper_tool import fetch_rendered_html_tool
from ..tools.execute_selenium_code_tool import execute_selenium_code_tool
from ..tools.results_formatter_tool import results_formatter_tool


def create_qa_agent():

    tools = [
        fetch_rendered_html_tool,
        test_case_generator_tool,
        selenium_code_generator_tool,
        execute_selenium_code_tool,
        results_formatter_tool,
    ]

    agent = create_agent(
        model=llm,
        tools=tools,
        system_prompt=SYSTEM_PROMPT
    )

    return agent


def run_agent(agent, messages):
    return agent.invoke({"messages": messages})