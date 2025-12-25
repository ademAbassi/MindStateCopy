#ai/src/agent/agent/llm_agent.py
from langchain.agents import create_agent

from ..agent.openai_client import llm
from ..agent.prompts import SYSTEM_PROMPT

from ..tools.test_case_generator_tool import test_case_generator_tool
from ..tools.selenium_code_generator_tool import selenium_code_generator_tool
from ..tools.web_scraper_tool import fetch_rendered_html_tool
from ..tools.execute_selenium_code_tool import execute_selenium_code_tool
from ..tools.results_formatter_tool import results_formatter_tool

from ..services.tool_interceptor import ToolInterceptor
from ..services.tool_callback_handler import ToolInterceptionCallbackHandler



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

    return agent


def run_agent(agent, messages):
    interceptor = ToolInterceptor()  # Fresh instance
    callback = ToolInterceptionCallbackHandler(interceptor)

    result = agent.invoke({"messages": messages}, config={"callbacks": [callback]})

    return {
        "messages": result["messages"],
        "captured_data": interceptor.get_captured_data(),
        "summary": interceptor.get_summary()
    }