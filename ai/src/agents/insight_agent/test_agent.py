# ai/src/agents/insight_agent/test_agent.py

from agent import agent


def run_altair_test():
    print("--- Starting Altair Gallery Agent Test ---")

    # This query tests both Altair tools:
    # 1. list_altair_examples to find the link
    # 2. get_altair_chart_code to extract the code
    query = "show me the  % of the world population by country"

    print(f"User Request: {query}\n")

    try:
        # Note: create_agent returns an AgentExecutor in many versions of LangChain
        # We use invoke (standard for recent versions) or run
        result = agent.invoke({"messages": [{"role": "user", "content": query}]})

        print("--- Agent Result ---")
        if isinstance(result, dict):
            if "output" in result:
                print(result["output"])
            elif "messages" in result:
                # LangGraph style: print the last few messages or response
                for msg in result["messages"]:
                    if hasattr(msg, 'role') and msg.role == 'ai' or (
                            not hasattr(msg, 'role') and "AIMessage" in str(type(msg))):
                        role = "AI"
                        content = msg.content if hasattr(msg, 'content') else str(msg)
                        print(f"\n{content}\n")
                    elif hasattr(msg, 'type') and msg.type == 'ai':
                        print(f"\n{msg.content}\n")
            else:
                print(f"Unknown result format: {result}")
        else:
            print(result)

    except Exception as e:
        print(f"\n[ERROR] Failed to run agent: {e}")
        print("\nTroubleshooting:")
        print("1. Ensure OPENAI_API_KEY is correct in file.py")
        print("2. Ensure requirements are installed: pip install requests beautifulsoup4 langchain-openai")


if __name__ == "__main__":
    run_altair_test()
