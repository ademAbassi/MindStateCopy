from .agent import call_gpt


SYSTEM_PROMPT = """
You are an internal assistant for bank employees.
You answer concisely, professionally, and help the user step by step.
"""

def chat():
    print("💬 Bank Assistant — type 'exit' to quit.\n")

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT}
    ]

    while True:
        user_input = input("👤 User: ")
        if user_input.strip().lower() in ["exit", "quit"]:
            print("👋 Goodbye.")
            break

        messages.append({"role": "user", "content": user_input})
        assistant = call_gpt(messages)
        messages.append({"role": "assistant", "content": assistant})

        print(f"🤖 Assistant: {assistant}\n")


if __name__ == "__main__":
    chat()
