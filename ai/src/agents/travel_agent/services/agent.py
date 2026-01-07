# ai/src/agents/travel_agent/services/agent.py
from typing import Any
from langchain_community.chat_message_histories import SQLChatMessageHistory
from langchain_core.messages import BaseMessage
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI

from ..config import OPENAI_API_KEY
from ..prompt import SYSTEM_PROMPT
from ..tools.flight_search_tool import flight_search_tool
from ..tools.hotel_search_tool import hotel_search_tool
from ..utils.logger import log

from ai.src.data.db import engine


def create_travel_agent():
    """ Create a fresh travel agent instance with all tools """
    log.info("[AGENT] Creating travel agent with LLM and tools")
    
    llm = ChatOpenAI(
        model="gpt-4o-mini",
        api_key=OPENAI_API_KEY,
        temperature=0,
    )

    # Flight + Hotel search tools
    tools = [flight_search_tool, hotel_search_tool]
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
        table_name="travel_agent_chat"
    )
