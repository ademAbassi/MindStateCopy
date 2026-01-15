# ai/src/agents/qa_automation/v2/services/agent_service.py
"""
Service layer for QA Agent v2 (MCP-based)

This service provides functions to create and manage v2 agent instances.
"""

from langchain_community.chat_message_histories import SQLChatMessageHistory

from ai.src.agents.qa_automation.v2.agent import create_qa_agent_v2, run_agent_v2
from ai.src.data.db import engine


def get_chat_history_v2(session_id: str) -> SQLChatMessageHistory:
    """
    Get or create chat history for a v2 agent session from database.
    
    Args:
        session_id: Session identifier
        
    Returns:
        SQLChatMessageHistory instance
    """
    return SQLChatMessageHistory(
        session_id=session_id,
        connection=engine,
        table_name="qa_chat_v2"  # Separate table for v2
    )


def create_agent_v2(session_id: str):
    """
    Create a QA Agent v2 instance
    
    Args:
        session_id: Unique session identifier
        
    Returns:
        Agent instance
    """
    return create_qa_agent_v2(session_id=session_id)


def run_v2_agent(agent, messages):
    """
    Run the v2 agent with given messages
    
    Args:
        agent: Agent instance
        messages: List of messages
        
    Returns:
        Agent response
    """
    return run_agent_v2(agent, messages)
