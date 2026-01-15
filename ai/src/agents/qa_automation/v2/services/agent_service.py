# ai/src/agents/qa_automation/v2/services/agent_service.py
from langchain_community.chat_message_histories import SQLChatMessageHistory

from ..agent import create_qa_agent_v2, run_agent_v2
from ..utils.logger import log

from ai.src.data.db import engine


def get_chat_history_v2(session_id: str) -> SQLChatMessageHistory:
    """ Get or create chat history for a v2 agent session from database """
    log.debug(f"[AGENT_SERVICE_V2] Creating chat history - session_id: {session_id}")
    return SQLChatMessageHistory(
        session_id=session_id,
        connection=engine,
        table_name="qa_chat_v2"
    )


def create_agent_v2(session_id: str):
    """ Create a QA Agent v2 instance """
    log.info(f"[AGENT_SERVICE_V2] Creating v2 agent - session_id: {session_id}")
    return create_qa_agent_v2(session_id=session_id)


def run_v2_agent(agent, messages):
    """ Run the v2 agent with given messages """
    log.debug(f"[AGENT_SERVICE_V2] Running agent - message_count: {len(messages)}")
    return run_agent_v2(agent, messages)
