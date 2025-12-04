import os
import json
import yaml

from langchain_openai import ChatOpenAI
from langchain.agents import create_agent
from langchain_core.tools import Tool


from ai.src.agents.qa_automation.tools.ui_testing_tool import UiTestingTool
from ai.src.agents.qa_automation.agent.prompts import AGENT_SYSTEM_PROMPT


# Load YAML tests files by name or ID
def load_test_yaml(test_name: str):
    tests_dir = os.path.join(os.path.dirname(__file__), "..", "tests")
    for file in os.listdir(tests_dir):
        if test_name.lower() in file.lower():
            with open(os.path.join(tests_dir, file), "r") as f:
                return yaml.safe_load(f)
    raise ValueError(f"No YAML test found for: {test_name}")


def build_agent(mock_ui_url: str):

    ui_tool_instance = UiTestingTool(base_url=mock_ui_url, headless=False)

    # Tool wrapper function
    def run_ui_test(yaml_string: str):
        test_yaml = json.loads(yaml_string)
        steps = test_yaml["steps"]
        results = []

        for step in steps:
            action = step["action"]

            if action == "login":
                res = ui_tool_instance.login()
                results.append(res.__dict__)

            elif action == "customer_creation":
                data = step.get("data", {})
                rr = ui_tool_instance.run_customer_creation_flow(data)
                for r in rr:
                    results.append(r.__dict__)

        ui_tool_instance.close()
        return json.dumps(results, indent=2)

    # CORRECT LangChain tool wrapper
    ui_tool = Tool(
        name="ui_testing_tool",
        description="Executes UI tests via Selenium using YAML definition.",
        func=run_ui_test,
    )

    llm = ChatOpenAI(
        model="gpt-4.1",
        temperature=0,
    )

    # EXACT same agent pattern as your Bank Agent
    agent = create_agent(
        model=llm,
        tools=[ui_tool],
        system_prompt=AGENT_SYSTEM_PROMPT,
    )

    return agent, load_test_yaml
