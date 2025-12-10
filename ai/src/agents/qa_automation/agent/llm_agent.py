#ai/src/agents/qa_automation/agent/llm_agent.py
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI
from dotenv import load_dotenv
import os

from ai.src.agents.qa_automation.tools.web_scraper_tool import (
    fetch_html_tool,
    fetch_rendered_html_tool
)
from ai.src.agents.qa_automation.tools.file_tools import (
    generate_yaml_test_tool
)
from ai.src.agents.qa_automation.tools.run_dynamic_ui_test import (
    run_dynamic_ui_test_tool
)
from ai.src.agents.qa_automation.tools.test_case_generator_tool import (
    test_case_generator_tool
)
from ai.src.agents.qa_automation.tools.selenium_code_generator_tool import (
    selenium_code_generator_tool
)
from ai.src.agents.qa_automation.tools.results_formatter_tool import (
    results_formatter_tool
)
from ai.src.agents.qa_automation.agent.prompts import SYSTEM_PROMPT


load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
MODEL_QA = "gpt-4.1-mini"


def create_qa_agent():
    llm = ChatOpenAI(
        model=MODEL_QA,
        api_key=OPENAI_API_KEY,
        temperature=0
    )

    tools = [
        fetch_html_tool,
        fetch_rendered_html_tool,
        test_case_generator_tool,
        selenium_code_generator_tool,
        generate_yaml_test_tool,
        run_dynamic_ui_test_tool,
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
