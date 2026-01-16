# ai/src/agents/qa_automation/v2/api/routes/qa_routes.py
from fastapi import APIRouter, Form, HTTPException, Depends
from langchain_core.messages import HumanMessage
from sqlalchemy.orm import Session
from uuid import uuid4

from ...agent.mcp_agent import cleanup_mcp_session_async, initialize_mcp_session_async, run_agent_v2_async
from ...services.agent_service import get_chat_history_v2
from ...services.state_extractor import update_session_state_v2
from ...services.history_service import delete_session_history_v2, get_session_history_v2
from ...utils.logger import log

from ai.src.data.db import get_db


router = APIRouter(prefix="/api/qa-agent-v2", tags=["QA Agent v2"])

# In-memory store for v2 agent sessions
SESSIONS_V2 = {}


@router.post("/initialize")
async def initialize_session_v2():
    """ Initialize a new QA agent v2 session (MCP-based) and return the session ID """
    session_id = str(uuid4())

    try:
        # Import the async version


        # Initialize MCP session and create agent (async)
        agent = await initialize_mcp_session_async(session_id)

        SESSIONS_V2[session_id] = {
            "test_cases": None,  # Stores generated test cases
            "test_results": None,  # Stores test execution results
            "version": "v2"
        }

        log.info(f"[QA_ROUTES_V2] Session initialized - session_id: {session_id}")

        return {
            "session_id": session_id,
            "version": "v2",
            "llm_provider": "openai"
        }

    except RuntimeError as e:
        # MCP initialization failed
        error_message = str(e)
        log.error(f"[QA_ROUTES_V2] MCP initialization failed - error: {error_message}")
        raise HTTPException(
            status_code=500,
            detail={
                "error": "MCP initialization failed",
                "message": error_message,
                "hint": "Make sure Node.js/npx is installed and in PATH"
            }
        )
    except Exception as e:
        log.error(f"[QA_ROUTES_V2] Unexpected initialization error - error: {e}")
        raise HTTPException(
            status_code=500,
            detail={
                "error": "Initialization failed",
                "message": str(e)
            }
        )


@router.post("/talk/{session_id}")
async def talk_to_agent_v2(
        session_id: str,
        user_input: str = Form(...),
):
    """ Send a message to the QA agent v2 and receive a response """
    log.info(f"[QA_ROUTES_V2] Talk request - session_id: {session_id}, input_length: {len(user_input)}")

    if session_id not in SESSIONS_V2:
        log.warning(f"[QA_ROUTES_V2] Invalid session - session_id: {session_id}")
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


        # Run agent in the same async context (this is the key fix)
        result = await run_agent_v2_async(session_id, all_messages)

        # Extract response
        if isinstance(result, dict) and "messages" in result:
            assistant_message = result["messages"][-1].content
        else:
            # Fallback if result structure is different
            assistant_message = str(result)

        log.info(f"[QA_ROUTES_V2] Agent completed - session_id: {session_id}, response_length: {len(assistant_message)}")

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
        log.error(f"[QA_ROUTES_V2] Session not found - session_id: {session_id}")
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
        log.error(f"[QA_ROUTES_V2] MCP tool error - session_id: {session_id}, error: {error_message}")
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
        log.error(f"[QA_ROUTES_V2] Execution failed - session_id: {session_id}, error: {e}")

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


@router.get("/history/{session_id}")
def get_history_v2(session_id: str, db: Session = Depends(get_db)):
    """ Retrieve conversation history for a v2 agent session """

    return get_session_history_v2(session_id, db)


@router.delete("/history/{session_id}")
async def delete_history_v2(session_id: str, db: Session = Depends(get_db)):
    """ Delete conversation history for a v2 agent session """
    try:
        await cleanup_mcp_session_async(session_id)
        log.info(f"[QA_ROUTES_V2] MCP session cleaned up - session_id: {session_id}")
    except Exception as e:
        log.warning(f"[QA_ROUTES_V2] MCP cleanup failed - session_id: {session_id}, error: {e}")

    # Remove from memory
    if session_id in SESSIONS_V2:
        del SESSIONS_V2[session_id]

    return delete_session_history_v2(session_id, db)
