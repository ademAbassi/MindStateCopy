# ai/src/agents/travel_agent/services/agent.py

from typing import List

from langchain_core.messages import BaseMessage
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI

from sqlalchemy.orm import Session

from ..config import OPENAI_API_KEY
from ..prompt import SYSTEM_PROMPT
from ..tools.flight_search_tool import flight_search_tool
from ..tools.hotel_search_tool import hotel_search_tool
from ..utils.logger import log

from ai.src.data.db import SessionLocal
from ai.src.agents.travel_agent.db.langchain_history import (
    SQLAlchemyChatHistory,
)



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


def run_agent(agent, messages: List[BaseMessage]):
    log.info(f"[AGENT] Running agent with {len(messages)} messages")
    result = agent.invoke({"messages": messages})
    log.info("[AGENT] Agent execution completed")
    return result



def get_chat_history(conversation_id: str, db: Session) -> SQLAlchemyChatHistory:
    """
    Get chat history backed by SQLAlchemy (LangChain compatible)
    db: Session = SessionLocal()
    """
    return SQLAlchemyChatHistory(
        session_id=conversation_id,
        db=db,
    )

