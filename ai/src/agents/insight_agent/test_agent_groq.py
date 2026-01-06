# ai/src/agents/insight_agent/test_agent_qroq.py
from agent import agent
def run_groq_test():
    print("--- Starting Groq Altair Gallery Agent Test ---")
    query = "I want to create an Ai agent as a services startup , show me top ai startup companies in this field"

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
                # Print human query and then full AI response
                for msg in result["messages"]:
                    if hasattr(msg, 'role') and msg.role == 'ai' or (
                            not hasattr(msg, 'role') and "AIMessage" in str(type(msg))):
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
        print("1. Ensure API keys are correct in .env")
        print("2. Ensure requirements are installed")


if __name__ == "__main__":
    run_groq_test()
