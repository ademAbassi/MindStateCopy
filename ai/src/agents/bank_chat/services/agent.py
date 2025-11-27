# ai/src/agents/bank_chat/services/agent.py

from typing import TypedDict, Annotated, Sequence
from langchain_core.messages import BaseMessage
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI

from ai.src.agents.bank_chat.prompt import SYSTEM_PROMPT
from ai.src.agents.bank_chat.tools.email_tool import email_tool
from ai.src.agents.bank_chat.tools.rag_tool import rag_tool
from ai.src.agents.bank_chat.config import OPENAI_API_KEY, MODEL
from ai.src.agents.bank_chat.tools.doc_edit_tool import apply_doc_edits_tool


class AgentState(TypedDict):
    messages: Annotated[Sequence[BaseMessage], lambda x, y: x + y]


def create_bank_agent():
    llm = ChatOpenAI(
        model=MODEL,
        api_key=OPENAI_API_KEY,
        temperature=0,
    )

    # Email + RAG tools
    tools = [email_tool, rag_tool,apply_doc_edits_tool]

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
