# ai/src/agents/insurance_agent/services/agent.py
from typing import Any

from langchain_community.chat_message_histories import SQLChatMessageHistory
from langchain_core.messages import BaseMessage
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI

from ..config import OPENAI_API_KEY
from ..prompt import SYSTEM_PROMPT
from ai.src.data.db import engine


def create_insurance_agent(streaming: bool = False):
    """ Create a fresh insurance agent instance """
    llm = ChatOpenAI(
        model="gpt-4o-mini",
        api_key=OPENAI_API_KEY,
        temperature=0,
        streaming=streaming,
    )

    # For now, no specific tools for insurance agent
    tools = []

    agent = create_agent(
        model=llm,
        tools=tools,
        system_prompt=SYSTEM_PROMPT,
    )

    return agent


def get_chat_history(conversation_id: str) -> SQLChatMessageHistory:
    """ Get or create chat history for a conversation from database """
    return SQLChatMessageHistory(
        session_id=conversation_id,
        connection=engine,
        table_name="insurance_chat"
    )


def empty_str_to_none(v: Any) -> Any:
    if v == "":
        return None
    return v
