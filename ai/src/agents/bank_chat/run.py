# ai\src\agents\bank_chat\run.py
from langchain_core.messages import HumanMessage, ToolMessage
from ai.src.agents.bank_chat.services.agent import create_bank_agent, run_agent



def main():
    agent = create_bank_agent()
    messages = []  # conversation history

    print("\n🏦 Bank Email Agent — Auto-Send Mode\n")

    while True:
        user_input = input("👤 You: ").strip()

        if user_input.lower() in ["exit", "quit"]:
            print("👋 Goodbye!")
            break

        messages.append(HumanMessage(content=user_input))
        result = run_agent(agent, messages)

        # get last message
        last = result["messages"][-1]

        # If last message is a ToolMessage → the tool finished executing
        if isinstance(last, ToolMessage):
            tool_data = last.content  # JSON string
            import json
            tool_result = json.loads(tool_data)

            # Success path
            if tool_result["status"] == "success":
                print(
                    f'\n🤖 Assistant: Email sent to {tool_result["sent_to"]} '
                    f'with subject "{tool_result["subject"]}".\n'
                )
            else:
                # Error path
                print(
                    f'\n🤖 Assistant: Email failed to send. '
                    f'Error code: {tool_result["code"]}.\n'
                )

        else:
            # Normal assistant response (confirmation, extraction, etc.)
            print("\n🤖 Assistant:", last.content, "\n")

        messages = result["messages"]


if __name__ == "__main__":
    main()
