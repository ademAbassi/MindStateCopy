import sys
from langchain_core.messages import HumanMessage

from ai.src.agents.qa_automation.agent.llm_agent import create_qa_agent, run_agent


def main():
    print("🚀 QA Automation Agent Ready\n")

    url = input("🔗 Enter URL to analyze and test: ").strip()

    if not url:
        print("❌ No URL provided.")
        sys.exit(1)

    print(f"\n🔍 Starting automated QA analysis for: {url}")
    print("📋 Agent will: scrape HTML → generate test cases → create Selenium code → run tests → return results\n")

    agent = create_qa_agent()

    message = HumanMessage(
        content=f"""
Analyze and test this URL: {url}

Complete workflow:
1. Scrape the HTML (use fetch_rendered_html if needed)
2. Generate comprehensive test cases using AI analysis
3. Generate Selenium code for the test cases
4. Run the tests (YAML-based runner preferred)
5. Format and return detailed results

Be autonomous and thorough. Generate test cases that cover happy paths, edge cases, and negative scenarios.
"""
    )

    result = run_agent(agent, [message])

    print("\n" + "="*80)
    print("=== QA AUTOMATION TEST REPORT ===")
    print("="*80 + "\n")
    
    # Extract the final AI message (the summary)
    if isinstance(result, dict) and 'messages' in result:
        messages = result['messages']
        # Get the last AI message
        for msg in reversed(messages):
            if hasattr(msg, 'content') and msg.content and not msg.content.startswith('✅') and not msg.content.startswith('ERROR'):
                print(msg.content)
                break
    else:
        print(result)
    
    print("\n" + "="*80)


if __name__ == "__main__":
    main()
