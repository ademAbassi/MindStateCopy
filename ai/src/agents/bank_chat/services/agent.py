# ai/src/agents/bank_chat/services/agent.py
from typing import Any

from langchain_community.chat_message_histories import SQLChatMessageHistory
from langchain_core.messages import BaseMessage
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI

from ..config import OPENAI_API_KEY, MODEL
from ..prompt import SYSTEM_PROMPT
from ..tools.email_tool import email_tool
from ..tools.rag_tool import rag_tool
from ..tools.docx_edit import apply_doc_edits_tool

from ai.src.data.db import engine


def create_bank_agent():
    """ Create a fresh bank agent instance with all tools """
    llm = ChatOpenAI(
        model=MODEL,
        api_key=OPENAI_API_KEY,
        temperature=0,
    )

    # Email + RAG + DOCX tools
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


def get_chat_history(conversation_id: str) -> SQLChatMessageHistory:
    """ Get or create chat history for a conversation from database """
    return SQLChatMessageHistory(
        session_id=conversation_id,
        connection=engine,
        table_name="bank_chat"
    )


# Helper function to convert empty string to None (Swagger sends "" for empty file)
def empty_str_to_none(v: Any) -> Any:
    if v == "":
        return None
    return v