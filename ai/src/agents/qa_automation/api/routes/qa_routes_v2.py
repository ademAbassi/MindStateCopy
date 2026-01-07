# ai/src/agents/qa_automation/api/routes/qa_routes_v2.py
"""
QA Agent v2 Routes (MCP-Based) - FIXED

This file contains all API endpoints for the v2 agent.
Fixed to properly handle async MCP session lifecycle.
"""

import logging
from uuid import uuid4

from fastapi import APIRouter, Form, HTTPException, Depends
from langchain_core.messages import HumanMessage
from sqlalchemy.orm import Session

from ai.src.agents.qa_automation.services.agent_v2_service import get_chat_history_v2
from ai.src.agents.qa_automation.services.state_extractor_v2 import update_session_state_v2
from ai.src.data.db import get_db

log = logging.getLogger(__name__)

router_v2 = APIRouter(prefix="/api/qa-agent-v2", tags=["QA Agent v2"])

# In-memory store for v2 agent sessions
SESSIONS_V2 = {}


@router_v2.post("/initialize")
async def initialize_session_v2():
    """
    Initialize a new QA agent v2 session (MCP-based) and return the session ID.

    This endpoint creates a new v2 agent instance that uses Chrome DevTools MCP
    for direct browser control with OpenAI.

    Returns:
        dict: Session information including session_id and version

    Raises:
        HTTPException: If initialization fails (e.g., npx not found)
    """
    session_id = str(uuid4())

    try:
        # Import the async version
        from ai.src.agents.qa_automation.agent_v2.mcp_agent import initialize_mcp_session_async

        # Initialize MCP session and create agent (async)
        agent = await initialize_mcp_session_async(session_id)

        SESSIONS_V2[session_id] = {
            "test_cases": None,  # Stores generated test cases
            "test_results": None,  # Stores test execution results
            "version": "v2"
        }

        log.info(f"Initialized v2 session: {session_id}")

        return {
            "session_id": session_id,
            "version": "v2",
            "llm_provider": "openai"
        }

    except RuntimeError as e:
        # MCP initialization failed
        error_message = str(e)
        log.error(f"Failed to initialize session: {error_message}")
        raise HTTPException(
            status_code=500,
            detail={
                "error": "MCP initialization failed",
                "message": error_message,
                "hint": "Make sure Node.js/npx is installed and in PATH"
            }
        )
    except Exception as e:
        log.error(f"Unexpected error during initialization: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail={
                "error": "Initialization failed",
                "message": str(e)
            }
        )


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
        dict: Response containing session_id, response text, test_cases, test_results, and version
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

    try:
        # Import the async version
        from ai.src.agents.qa_automation.agent_v2.mcp_agent import run_agent_v2_async

        # Run agent in the same async context (this is the key fix)
        result = await run_agent_v2_async(session_id, all_messages)

        # Extract response
        if isinstance(result, dict) and "messages" in result:
            assistant_message = result["messages"][-1].content
        else:
            # Fallback if result structure is different
            assistant_message = str(result)

        log.info(f"Agent v2 execution completed for session {session_id}")

        # Update session state with extracted data
        SESSIONS_V2[session_id] = update_session_state_v2(
            SESSIONS_V2[session_id],
            assistant_message
        )

        # Save messages to history
        chat_history.add_user_message(user_input)
        chat_history.add_ai_message(assistant_message)

        return {
            "session_id": session_id,
            "response": assistant_message,
            "test_cases": SESSIONS_V2[session_id].get("test_cases"),
            "test_results": SESSIONS_V2[session_id].get("test_results"),
            "version": "v2"
        }

    except ValueError as e:
        # Session not found error
        log.error(f"Session error: {e}")
        raise HTTPException(
            status_code=404,
            detail={
                "error": "Session not found",
                "message": str(e),
                "session_id": session_id
            }
        )

    except RuntimeError as e:
        # MCP-specific errors
        error_message = str(e)
        log.error(f"MCP Runtime error in v2 agent: {error_message}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail={
                "error": "MCP tool execution failed",
                "message": error_message,
                "session_id": session_id
            }
        )

    except Exception as e:
        # Capture full error with traceback
        import traceback
        full_error = traceback.format_exc()
        log.error(f"Error in v2 agent execution: {e}\n{full_error}")

        raise HTTPException(
            status_code=500,
            detail={
                "error": "Agent execution failed",
                "message": str(e),
                "session_id": session_id,
                "type": type(e).__name__,
                "traceback": full_error
            }
        )


@router_v2.get("/history/{session_id}")
def get_history_v2(session_id: str, db: Session = Depends(get_db)):
    """
    Retrieve conversation history for a v2 agent session

    Args:
        session_id: The session ID
        db: Database session

    Returns:
        dict: Conversation history
    """
    from ai.src.agents.qa_automation.services.history_service import get_session_history
    return get_session_history(session_id, db)


@router_v2.delete("/history/{session_id}")
async def delete_history_v2(session_id: str, db: Session = Depends(get_db)):
    """
    Delete conversation history for a v2 agent session

    Args:
        session_id: The session ID
        db: Database session

    Returns:
        dict: Deletion status
    """
    from ai.src.agents.qa_automation.services.history_service import delete_session_history

    # Cleanup MCP session if it exists (async)
    from ai.src.agents.qa_automation.agent_v2.mcp_agent import cleanup_mcp_session_async

    try:
        await cleanup_mcp_session_async(session_id)
        log.info(f"Cleaned up MCP session for {session_id}")
    except Exception as e:
        log.warning(f"Failed to cleanup MCP session: {e}")

    # Remove from memory
    if session_id in SESSIONS_V2:
        del SESSIONS_V2[session_id]

    return delete_session_history(session_id, db)


@router_v2.get("/health")
def health_check_v2():
    """Health check endpoint for v2 agent"""
    return {
        "status": "healthy",
        "version": "v2",
        "active_sessions": len(SESSIONS_V2)
    }