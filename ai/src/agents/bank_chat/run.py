from .agent import call_gpt


SYSTEM_PROMPT = """
You are an internal assistant for bank employees.
You can call the following tool when needed:

1) email_tool(to, subject, body)

When you want to use the tool, respond ONLY with a JSON object in this exact format:

{
  "tool": "email_tool",
  "args": {
    "to": "email@example.com",
    "subject": "subject here",
    "body": "email body here"
  }
}

DO NOT include other text before or after the JSON.
If no tool is needed, answer normally.
"""


import json
from .agent import call_gpt
from .tools import email_tool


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
        assistant_reply = call_gpt(messages)

        # Try to detect JSON tool call
        try:
            tool_call = json.loads(assistant_reply)
        except:
            tool_call = None

        # If GPT requested a tool
        if tool_call and "tool" in tool_call:
            tool = tool_call["tool"]
            args = tool_call["args"]

            if tool == "email_tool":
                result = email_tool(**args)
                print(f"\n🤖 Tool result: {result}\n")
                continue

        # Otherwise normal assistant message
        print(f"🤖 Assistant: {assistant_reply}\n")
        messages.append({"role": "assistant", "content": assistant_reply})



if __name__ == "__main__":
    chat()
