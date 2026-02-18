# ai/src/agents/finance_agent2/services/agent.py
from typing import Any

from langchain_community.chat_message_histories import SQLChatMessageHistory
from langchain_core.messages import BaseMessage
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI

from ..config import OPENAI_API_KEY
from ..prompt import SYSTEM_PROMPT
from ..tools.email_tool import email_tool
from ..tools.rag_tool import rag_tool
from ..tools.finance_tool import finance_tools, set_current_conversation
from ..tools.chart_tool import chart_tools
from ..tools.report_tool import generate_report
from ..utils.logger import log

from ai.src.data.db import engine


def create_finance_agent(streaming: bool = False):
    """Create a fresh finance agent instance with all tools"""
    log.info(f"[AGENT] Creating finance agent with LLM and tools, streaming={streaming}")
    
    llm = ChatOpenAI(
        model="gpt-4o-mini",
        api_key=OPENAI_API_KEY,
        temperature=0,
        streaming=streaming,
    )

    # Email + RAG + Finance Analysis + Chart tools + Report
    tools = [email_tool, rag_tool] + finance_tools + chart_tools + [generate_report]
    log.info(f"[AGENT] Tools loaded: {[t.name for t in tools]}")

    agent = create_agent(
        model=llm,
        tools=tools,
        system_prompt=SYSTEM_PROMPT,
    )

    return agent


def run_agent(agent, messages: list[BaseMessage], conversation_id: str = None):
    """
    Run the agent with the full conversation history.
    Returns the full result (including updated messages).
    
    Args:
        agent: The LangChain agent
        messages: List of conversation messages
        conversation_id: Optional conversation ID for tool context
    """
    log.info(f"[AGENT] Running agent with {len(messages)} messages")
    
    # Set current conversation for tools to access
    if conversation_id:
        set_current_conversation(conversation_id)
    
    result = agent.invoke({"messages": messages})
    log.info("[AGENT] Agent execution completed")
    return result


def get_chat_history(conversation_id: str) -> SQLChatMessageHistory:
    """Get or create chat history for a conversation from database"""
    return SQLChatMessageHistory(
        session_id=conversation_id,
        connection=engine,
        table_name="finance_chat"
    )


# Helper function to convert empty string to None (Swagger sends "" for empty file)
def empty_str_to_none(v: Any) -> Any:
    if v == "":
        return None
    return v
