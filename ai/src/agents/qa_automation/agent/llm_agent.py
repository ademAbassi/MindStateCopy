import os
import json
import yaml

from langchain_openai import ChatOpenAI
from langchain.agents import create_agent
from langchain_core.tools import Tool

from ai.src.agents.qa_automation.tools.web_scraper_tool import fetch_html_tool
from ai.src.agents.qa_automation.tools.file_tools import generate_yaml_test_tool
from ai.src.agents.qa_automation.tools.run_dynamic_ui_test import run_dynamic_ui_test_tool
from ai.src.agents.qa_automation.agent.prompts import SYSTEM_PROMPT


def load_test_yaml(test_name: str):
    tests_dir = os.path.join(os.path.dirname(__file__), "..", "tests")
    for file in os.listdir(tests_dir):
        if test_name.lower() in file.lower():
            with open(os.path.join(tests_dir, file), "r") as f:
                return yaml.safe_load(f)
    raise ValueError(f"No test found: {test_name}")


def build_agent():

    llm = ChatOpenAI(
        model="gpt-4.1-mini",
        temperature=0,
        api_key=os.getenv("OPENAI_API_KEY_BANK_CHAT")
    )

    agent = create_agent(
        model=llm,
        tools=[
            fetch_html_tool,
            generate_yaml_test_tool,
            run_dynamic_ui_test_tool,
        ],
        system_prompt=SYSTEM_PROMPT,
    )

    return agent
