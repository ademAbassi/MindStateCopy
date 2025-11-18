# ai/src/agents/bank_chat/agent.py

from typing import TypedDict, Annotated, Sequence
from langchain_core.messages import BaseMessage
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI

from .tools import email_tool
from .config import API_KEY, MODEL


SYSTEM_PROMPT = """
You are a strict email-sending assistant.

STEP 1 — EXTRACTION:
- Extract EXACTLY these fields:
  - recipient email
  - subject
  - body
- Do NOT modify, rewrite, or improve anything.

STEP 2 — CONFIRMATION:
- BEFORE sending the email, ask the user:

  You are about to send this email:
  To: <recipient>
  Subject: "<subject>"
  Body: "<body>"
  Do you confirm? (yes/no)

- Wait for user response.

STEP 3 — SENDING:
- If user says "yes", call the send_email tool.
- After tool execution, output exactly:

  Email sent to <recipient> with subject "<subject>" and body "<body>".

STEP 4 — CANCEL:
- If user says "no", respond:

  Email canceled.

RULES:
- NEVER produce extra text not requested.
- NEVER rewrite the email content.
- Follow the steps strictly.
"""


class AgentState(TypedDict):
    messages: Annotated[Sequence[BaseMessage], lambda x, y: x + y]


def create_bank_agent():
    llm = ChatOpenAI(
        model=MODEL,
        api_key=API_KEY,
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
