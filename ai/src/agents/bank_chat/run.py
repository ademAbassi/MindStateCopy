# ai/src/agents/bank_chat/run.py
from .agent import create_bank_agent, run_agent

def main():
    agent = create_bank_agent()

    print("\n🏦 Bank Email Agent — Auto-Send Mode\n")

    while True:
        user_input = input("👤 You: ").strip()

        if user_input.lower() in ["exit", "quit"]:
            print("👋 Goodbye!")
            break

        output = run_agent(agent, user_input)
        # output is now: Email sent to ... with subject "..." and body "..."
        print("\n🤖 Assistant:", output, "\n")


if __name__ == "__main__":
    main()
