import json
from .agent import call_gpt
from .tools import email_tool

SYSTEM_PROMPT = """
You are an internal assistant for bank employees.

When a user asks to write an email, follow this workflow:

1. Extract the recipient email, the subject, and the body content.
2. Generate a clean, formal, banking-standard draft email.
3. Format drafts EXACTLY like this:

Recipient: <EMAIL>
Subject: <SUBJECT>

<BODY>

4. After showing the draft, ALWAYS ask:
"Would you like me to send this email? (yes/no)"

5. If the user replies "yes":
Return ONLY the JSON tool call:

{
  "tool": "email_tool",
  "args": {
    "to": "<EMAIL>",
    "subject": "<SUBJECT>",
    "body": "<BODY>"
  }
}

6. If the user replies "no":
Ask:
"Would you like to modify the draft? (yes/no)"

7. If they want modifications, rewrite the draft and ask again.

8. NEVER send the email without explicit user approval.
"""


# -------------------------------------------------------
# Internal state
# -------------------------------------------------------
draft_text = None
awaiting_confirmation = False
awaiting_modification = False
draft_to = None
draft_subject = None
draft_body = None


# -------------------------------------------------------
# Helper to extract fields from draft
# -------------------------------------------------------
def parse_draft(draft: str):
    """
    Extract Recipient, Subject, Body from the draft.
    Expected GPT format:

    Recipient: <email>
    Subject: Something
                
    Body...
    """
    lines = draft.split("\n")

    recipient = None
    subject = None
    body_lines = []

    for line in lines:
        lower = line.lower().strip()

        if lower.startswith("recipient:"):
            recipient = line.split(":", 1)[1].strip()

        elif lower.startswith("subject:"):
            subject = line.split(":", 1)[1].strip()

    # BODY = everything after subject line
    body_started = False
    for line in lines:
        if body_started:
            body_lines.append(line)
        if line.lower().startswith("subject:"):
            body_started = True

    body = "\n".join(body_lines).strip()
    return recipient, subject, body


# -------------------------------------------------------
# Main chat loop
# -------------------------------------------------------
def chat():
    global draft_text, draft_to, draft_subject, draft_body
    global awaiting_confirmation, awaiting_modification

    print("💬 Bank Assistant — type 'exit' to quit.\n")

    messages = [{"role": "system", "content": SYSTEM_PROMPT}]

    while True:
        user_input = input("👤 User: ").strip()

        # Exit
        if user_input in ["exit", "quit"]:
            print("👋 Goodbye.")
            break

        # -----------------------------------------
        # CASE 1 — User confirms sending
        # -----------------------------------------
        if awaiting_confirmation:
            if user_input.lower() in ["yes", "y"]:
                print("\n📨 Sending email...")
                result = email_tool(
                    to=draft_to,
                    subject=draft_subject,
                    body=draft_body
                )
                print(f"🚀 Result: {result}\n")

                # Reset
                awaiting_confirmation = False
                draft_text = None
                continue

            elif user_input.lower() in ["no", "n"]:
                print("❌ Email not sent. Modify draft? (yes/no)")
                awaiting_confirmation = False
                awaiting_modification = True
                continue

        # -----------------------------------------
        # CASE 2 — User wants modification
        # -----------------------------------------
        if awaiting_modification:
            if user_input.lower() in ["no", "n"]:
                print("👍 Draft cancelled.")
                awaiting_modification = False
                draft_text = None
                continue

            elif user_input.lower() in ["yes", "y"]:
                print("✏️ What would you like to change?")
                continue

            else:
                # User gives modification → ask GPT to rewrite
                messages.append({
                    "role": "user",
                    "content": f"Rewrite this draft with modifications:\n{draft_text}\nModifications: {user_input}"
                })
                reply = call_gpt(messages)

                print(f"\n📄 Updated draft:\n{reply}\n")

                draft_text = reply
                draft_to, draft_subject, draft_body = parse_draft(reply)

                print("Would you like me to send this email? (yes/no)")
                awaiting_confirmation = True
                awaiting_modification = False
                continue

        # -----------------------------------------
        # NORMAL FLOW — Ask GPT
        # -----------------------------------------
        messages.append({"role": "user", "content": user_input})
        reply = call_gpt(messages)

        # Detect draft creation
        if "Would you like me to send this email?" in reply:
            print(f"\n📄 Draft created:\n{reply}\n")

            draft_text = reply
            draft_to, draft_subject, draft_body = parse_draft(reply)

            awaiting_confirmation = True
            continue

        # Otherwise normal assistant reply
        print(f"🤖 Assistant: {reply}\n")
        messages.append({"role": "assistant", "content": reply})


if __name__ == "__main__":
    chat()
