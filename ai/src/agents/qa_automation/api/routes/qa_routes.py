# ai/src/agents/qa_automation/api/routes/qa_routes.py
from typing import Annotated
import logging
import asyncio
from functools import partial

from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Depends
from pydantic import BeforeValidator
from pydantic.json_schema import SkipJsonSchema
from sqlalchemy.orm import Session
from uuid import uuid4

from langchain_core.messages import HumanMessage

from ai.src.agents.qa_automation.services.agent import create_qa_agent, run_agent, get_chat_history, empty_str_to_none
from ai.src.agents.qa_automation.services.history_service import get_session_history, delete_session_history
from ai.src.agents.qa_automation.services.state_extractor import update_session_state
from ai.src.agents.qa_automation.api.schemas.qa_agent import HistoryResponse, TalkResponse
from ai.src.agents.qa_automation.services.history_service import add_message_to_history

from ai.src.data.db import get_db

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api/qa-agent", tags=["QA Agent"])

# In-memory store for agent instances
SESSIONS = {}


@router.post("/initialize")
def initialize_session():
    """Initialize a new QA agent session and return the session ID."""
    session_id = str(uuid4())
    SESSIONS[session_id] = {
        "agent": create_qa_agent(),
        "test_cases": None,  # Stores generated test cases
        "selenium_code": None,  # Stores generated Selenium code
        "test_results": None  # Stores test execution results
    }
    return {"session_id": session_id}



@router.post("/talk/{session_id}", response_model=TalkResponse)
async def talk_to_agent(
        session_id: str,
        user_input: str = Form(...),

):
    """Send a message to the QA agent and receive a response."""
    log.info(f"Received message from session {session_id}: {user_input[:50]}...")
    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    # Get chat history from database
    chat_history = get_chat_history(session_id)
    
    # For now, we'll keep it simple - just use the user input

    message_content = user_input

    # Load all previous messages from database
    previous_messages = chat_history.messages
    
    # Add current user message
    current_user_message = HumanMessage(content=message_content)
    all_messages = previous_messages + [current_user_message]

    # Get agent from session
    agent = SESSIONS[session_id]["agent"]
    
    # Run agent in thread pool to avoid blocking the event loop
    # This is critical for Selenium test execution which is synchronous
    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(
        None,  # Use default thread pool executor
        partial(run_agent, agent, all_messages)
    )
    assistant_message = result["messages"][-1].content
    log.info(f"Agent execution completed for session {session_id}")

    # Update session state with extracted data
    SESSIONS[session_id] = update_session_state(SESSIONS[session_id], assistant_message)

    # Save user message and AI response to database
    chat_history.add_user_message(user_input)
    chat_history.add_ai_message(assistant_message)

    return TalkResponse(
        session_id=session_id,
        response=assistant_message,
        test_cases=SESSIONS[session_id].get("test_cases"),
        selenium_code=SESSIONS[session_id].get("selenium_code"),
        test_results=SESSIONS[session_id].get("test_results")
    )


@router.get("/history/{session_id}", response_model=HistoryResponse)
def get_history(session_id: str, db: Session = Depends(get_db)):
    """ Retrieve conversation history for a session """
    return get_session_history(session_id, db)


@router.delete("/history/{session_id}")
def delete_history(session_id: str, db: Session = Depends(get_db)):
    """ Delete conversation history for a session """
    return delete_session_history(session_id, db)


@router.post("/rerun/{session_id}")
async def rerun_test(session_id: str, payload: dict, db: Session = Depends(get_db)):
    """Rerun test with modified Selenium code."""
    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Session not found")

    updated_code = payload.get("selenium_code")
    test_cases = payload.get("test_cases") or SESSIONS[session_id].get("test_cases")

    if updated_code is None:
        raise HTTPException(status_code=400, detail="Missing selenium_code")

    # Get agent from session
    agent = SESSIONS[session_id]["agent"]

    # Update session state with new code
    SESSIONS[session_id] = update_session_state(
        SESSIONS[session_id],
        test_cases=test_cases,
        selenium_code=updated_code
    )

    # Prepare message to run the updated code
    run_message = HumanMessage(
        content=f"Run this selenium code:\n\n```python\n{updated_code}\n```"
    )

    # Get chat history
    chat_history = get_chat_history(session_id)
    previous_messages = chat_history.messages

    # Run agent with updated code in thread pool to avoid blocking
    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(
        None,
        partial(run_agent, agent, previous_messages + [run_message])
    )
    output_text = result["messages"][-1].content

    # Save user request and AI response to database
    chat_history.add_user_message(f"Rerun with modified code:\n```python\n{updated_code}\n```")
    chat_history.add_ai_message(output_text)

    return {
        "session_id": session_id,
        "results": output_text,
        "selenium_code": updated_code,
        "test_cases": test_cases
    }


