# ai/src/agents/bank_chat/services/agent.py
from typing import Any

from langchain_community.chat_message_histories import SQLChatMessageHistory
from langchain_core.messages import BaseMessage
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI

from ai.src.agents.bank_chat.prompt import SYSTEM_PROMPT
from ai.src.agents.bank_chat.config import OPENAI_API_KEY, MODEL

from ai.src.agents.bank_chat.tools.email_tool import email_tool
from ai.src.agents.bank_chat.tools.rag_tool import rag_tool
from ai.src.agents.bank_chat.tools.docx_edit import apply_doc_edits_tool
from ai.src.data.db import engine


def create_bank_agent():
    llm = ChatOpenAI(
        model=MODEL,
        api_key=OPENAI_API_KEY,
        temperature=0,
    )

    # Email + RAG tools
    tools = [email_tool, rag_tool, apply_doc_edits_tool]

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


def get_chat_history(session_id: str) -> SQLChatMessageHistory:
    """Get or create chat history for a session from database."""
    return SQLChatMessageHistory(
        session_id=session_id,
        connection=engine,
        table_name="bank_chat"
    )


# Helper function to convert empty string to None (Swagger sends "" for empty file)
def empty_str_to_none(v: Any) -> Any:
    if v == "":
        return None
    return v