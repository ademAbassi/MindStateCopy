# ai/src/agents/bank_chat/agent.py

from typing import TypedDict, Annotated, Sequence
from langchain_core.messages import BaseMessage, HumanMessage
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI

from .tools import email_tool
from .config import API_KEY, MODEL


SYSTEM_PROMPT = """
You are a strict email-sending assistant.

RULES:
1. Extract EXACTLY:
   - recipient email
   - subject
   - body
2. Use the values EXACTLY as the user provided them.
3. NEVER rewrite, modify, guess, or improve anything.
4. ALWAYS call the send_email tool immediately when all three fields are present.

AFTER TOOL CALL:
- When the send_email tool returns its result, you MUST produce ONE final message:
  Email sent to <recipient> with subject "<subject>" and body "<body>".
- Do NOT add anything else.
"""

class AgentState(TypedDict):
    messages: Annotated[Sequence[BaseMessage], lambda x, y: x + y]


def create_bank_agent():
    llm = ChatOpenAI(
        model=MODEL,
        api_key=API_KEY,
        temperature=0
    )

    tools = [email_tool]

    agent = create_agent(
        model=llm,
        tools=tools,
        system_prompt=SYSTEM_PROMPT,
    )

    return agent


def run_agent(agent, user_input: str) -> str:
    """
    Run the agent and return ONLY the final assistant message text.
    """
    messages = [HumanMessage(content=user_input)]
    result = agent.invoke({"messages": messages})

    # last message is the final AIMessage: "Email sent to ..."
    last_message = result["messages"][-1]
    return last_message.content
