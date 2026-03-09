# ai/src/agents/bank_chat/services/agent.py
import os
from typing import Any
from dotenv import load_dotenv

from langchain_community.chat_message_histories import SQLChatMessageHistory
from langchain_core.messages import BaseMessage
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI

from ..prompt import SYSTEM_PROMPT
from ..tools.email_tool import email_tool
from ..tools.rag_tool import rag_tool
from ..tools.docx_edit import apply_doc_edits_tool
from ..utils.logger import log

from ai.src.data.db import engine

load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_BANK_CHAT")


def create_bank_agent(streaming: bool = False):
    """ Create a fresh bank agent instance with all tools """
    log.info(f"[AGENT] Creating bank agent with LLM and tools, streaming={streaming}")
    
    llm = ChatOpenAI(
        model="gpt-4.1-mini",
        api_key=OPENAI_API_KEY,
        temperature=0,
        streaming=streaming,
    )

    # Email + RAG + DOCX tools
    tools = [email_tool, rag_tool, apply_doc_edits_tool]
    log.info(f"[AGENT] Tools loaded: {[t.name for t in tools]}")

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
    log.info(f"[AGENT] Running agent with {len(messages)} messages")
    result = agent.invoke({"messages": messages})
    log.info("[AGENT] Agent execution completed")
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