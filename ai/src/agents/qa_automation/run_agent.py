from ai.src.agents.qa_automation.agent.llm_agent import build_agent
from langchain_core.messages import HumanMessage

def main():
    print("🚀 QA Agent Ready")

    agent = build_agent()

    while True:
        url = input("\n🔗 Enter URL to test: ")

        msg = HumanMessage(content=f"Create and run UI test for this url: {url}")

        result = agent.invoke({"messages": [msg]})

        print("\n=== FINAL RESULT ===")
        print(result["messages"][-1].content)

if __name__ == "__main__":
    main()
