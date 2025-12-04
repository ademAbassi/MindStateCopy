import json
import os
from langchain_core.messages import HumanMessage

from ai.src.agents.qa_automation.agent.llm_agent import (
    build_agent,
    load_test_yaml,
)

# === CONFIG ===
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_BANK_CHAT")
MODEL = "gpt-4.1-mini"
# Correct file:// path for Selenium HTML
MOCK_UI_PATH = ""

""""(
    "file:///C:/Users/MSI/Documents/MINDSTATE/app/"
    "ai/src/agents/qa_automation/mock_ui/login_page.html"
)""" #TODO agent should generate html file


def main():
    print("🚀 QA Automation Agent Ready")

    agent, yaml_loader = build_agent(MOCK_UI_PATH)

    while True:
        user_query = input("\n❓ Ask QA Agent (tests name or instruction): ")

        # 1️⃣ Load YAML file matching the request
        try:
            yaml_obj = yaml_loader(user_query)
        except Exception as e:
            print(f"❌ Error: {e}")
            continue

        yaml_string = json.dumps(yaml_obj)

        # 2️⃣ Build the agent message
        message = HumanMessage(
            content=f"Run this tests using ui_testing_tool: {yaml_string}"
        )

        # 3️⃣ Invoke agent
        result = agent.invoke({"messages": [message]})

        # 4️⃣ Display result
        print("\n=== 🧪 TEST RESULT ===")
        print(result)


if __name__ == "__main__":
    main()
