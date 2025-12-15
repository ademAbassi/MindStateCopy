#ai/src/agents/qa_automation/agent/llm_agent.py
from langchain.agents import create_agent
from langchain_core.tools import StructuredTool
from langchain_openai import ChatOpenAI
from dotenv import load_dotenv
import os
from functools import partial

from ai.src.agents.qa_automation.tools.web_scraper_tool import (
    fetch_rendered_html_tool
)
from ai.src.agents.qa_automation.tools.test_case_generator_tool import (
    test_case_generator_handler, TestCaseGeneratorInput
)
from ai.src.agents.qa_automation.tools.selenium_code_generator_tool import (
    selenium_code_generator_handler, SeleniumCodeGeneratorInput
)
from ai.src.agents.qa_automation.tools.execute_selenium_code_tool import (
    execute_selenium_code_tool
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

    # Create bound versions of tools that use the agent's LLM
    test_case_generator_tool = StructuredTool(
        name="generate_test_cases",
        description="Analyze HTML content and generate comprehensive test cases using AI. Returns both human-readable summary and JSON data for downstream processing.",
        func=partial(test_case_generator_handler, llm),
        args_schema=TestCaseGeneratorInput,
    )
    
    selenium_code_generator_tool = StructuredTool(
        name="generate_selenium_code",
        description="Convert a test case into executable Selenium Python code with proper selectors, waits, and error handling.",
        func=partial(selenium_code_generator_handler, llm),
        args_schema=SeleniumCodeGeneratorInput,
    )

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
