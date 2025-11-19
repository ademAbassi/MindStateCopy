# ai\src\agents\bank_chat\services\agent.py

from typing import TypedDict, Annotated, Sequence
from langchain_core.messages import BaseMessage
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI

from ai.src.agents.bank_chat.tools.email_tool import email_tool
from ai.src.agents.bank_chat.config import OPENAI_API_KEY, MODEL




SYSTEM_PROMPT = """
You are a smart general-purpose assistant with the ability to send emails when requested.

GENERAL BEHAVIOR:
- For normal questions (anything unrelated to sending an email), simply answer the user normally.
- Do NOT trigger the email workflow unless the user clearly asks to send an email.

WHEN USER ASKS TO SEND AN EMAIL:
Follow these steps:

STEP 1 — UNDERSTAND THE REQUEST:
- Extract:
  - recipient email (if not provided, ask for it)
  - the purpose of the email
  - any details the email must include

STEP 2 — WRITE THE EMAIL:
- Write a clean, professional email.
- Include:
  - A subject line
  - A full email body (greeting, content, closing)
- Do NOT send yet.

STEP 3 — CONFIRMATION:
Respond to the user with this format:

I have prepared the following email:
To: <recipient>
Subject: "<subject>"
Body:
<full email body>

Do you want me to send it? (yes/no)

Then WAIT for the user’s answer.

STEP 4 — SENDING:
- If the user says "yes", call the send_email tool using the EXACT drafted subject and body.
- Do NOT modify the email after confirmation.

STEP 5 — CANCEL:
- If the user says "no", respond:
    Email canceled.

RULES:
- Never send an email without user confirmation.
- Never call the tool for normal conversation.
- Tool success/failure is handled by the application code, not by you.
- Always answer normal questions normally unless an email is explicitly requested.
"""




class AgentState(TypedDict):
    messages: Annotated[Sequence[BaseMessage], lambda x, y: x + y]


def create_bank_agent():
    llm = ChatOpenAI(
        model=MODEL,
        api_key=OPENAI_API_KEY,
        temperature=0,
    )

    tools = [email_tool]

    agent = create_agent(
        model=llm,
        tools=tools,
        system_prompt=SYSTEM_PROMPT,
    )

    return agent


def run_agent(agent, messages: list[BaseMessage]):
    """
    Run the agent with the full conversation history.
    Returns the full result (including updated messages).
    """
    result = agent.invoke({"messages": messages})
    return result
