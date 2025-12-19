# ai/src/agents/qa_automation/services/agent.py
from typing import Any

from langchain_community.chat_message_histories import SQLChatMessageHistory

# Import existing agent functions from llm_agent
from ai.src.agents.qa_automation.agent.llm_agent import create_qa_agent, run_agent
from ai.src.data.db import engine


def get_chat_history(session_id: str) -> SQLChatMessageHistory:
    """Get or create chat history for a session from database."""
    return SQLChatMessageHistory(
        session_id=session_id,
        connection=engine,
        table_name="qa_chat"
    )


# Helper function to convert empty string to None (Swagger sends "" for empty file)
def empty_str_to_none(v: Any) -> Any:
    if v == "":
        return None
    return v

