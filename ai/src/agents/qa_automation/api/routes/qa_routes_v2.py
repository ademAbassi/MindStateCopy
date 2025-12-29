# ai/src/agents/qa_automation/api/routes/qa_routes_v2.py
"""
QA Agent v2 Routes (MCP-Based)

This file contains all API endpoints for the v2 agent.
Completely separate from the v1 routes to avoid any conflicts.
"""

import logging
import asyncio
from functools import partial
from uuid import uuid4

from fastapi import APIRouter, Form, HTTPException
from langchain_core.messages import HumanMessage

from ai.src.agents.qa_automation.services.agent_v2_service import (
    create_agent_v2, 
    run_v2_agent, 
    get_chat_history_v2
)

log = logging.getLogger(__name__)

router_v2 = APIRouter(prefix="/api/qa-agent-v2", tags=["QA Agent v2"])

# In-memory store for v2 agent instances
SESSIONS_V2 = {}


@router_v2.post("/initialize")
def initialize_session_v2():
    """
    Initialize a new QA agent v2 session (MCP-based) and return the session ID.
    
    This endpoint creates a new v2 agent instance that uses Chrome DevTools MCP
    for direct browser control with OpenAI.
    
    Returns:
        dict: Session information including session_id and version
    """
    session_id = str(uuid4())
    SESSIONS_V2[session_id] = {
        "agent": create_agent_v2(session_id=session_id),
        "version": "v2"
    }
    return {
        "session_id": session_id,
        "version": "v2",
        "llm_provider": "openai"
    }


@router_v2.post("/talk/{session_id}")
async def talk_to_agent_v2(
        session_id: str,
        user_input: str = Form(...),
):
    """
    Send a message to the QA agent v2 and receive a response.
    
    Args:
        session_id: The session ID from initialization
        user_input: The user's message
        
    Returns:
        dict: Response containing session_id, response text, and version
    """
    log.info(f"Received message from v2 session {session_id}: {user_input[:50]}...")
    
    if session_id not in SESSIONS_V2:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    # Get chat history from database (v2 specific)
    chat_history = get_chat_history_v2(session_id)
    
    # Load all previous messages
    previous_messages = chat_history.messages
    
    # Add current user message
    current_user_message = HumanMessage(content=user_input)
    all_messages = previous_messages + [current_user_message]
    
    # Get agent from session
    agent = SESSIONS_V2[session_id]["agent"]
    
    # Run agent in thread pool executor
    loop = asyncio.get_event_loop()
    try:
        result = await loop.run_in_executor(
            None,
            partial(run_v2_agent, agent, all_messages)
        )
        
        # Extract response
        if isinstance(result, dict) and "messages" in result:
             assistant_message = result["messages"][-1].content
        else:
             # Fallback if result structure is different
             assistant_message = str(result)
             
        log.info(f"Agent v2 execution completed for session {session_id}")
        
        # Save messages to history
        chat_history.add_user_message(user_input)
        chat_history.add_ai_message(assistant_message)
        
        return {
            "session_id": session_id,
            "response": assistant_message,
            "version": "v2"
        }
        
    except Exception as e:
        log.error(f"Error in v2 agent execution: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router_v2.get("/health")
def health_check_v2():
    """Health check endpoint for v2 agent"""
    return {
        "status": "healthy",
        "version": "v2",
        "active_sessions": len(SESSIONS_V2)
    }
