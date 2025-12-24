# ai/src/agents/qa_automation/api/routes/qa_routes.py
"""
Simplified QA Agent routes with reliable tool interception.
"""

from typing import Optional
import logging
import asyncio
from functools import partial

from fastapi import APIRouter, Form, HTTPException, Depends
from sqlalchemy.orm import Session
from uuid import uuid4

from langchain_core.messages import HumanMessage

from ai.src.agents.qa_automation.services.agent import create_qa_agent, get_chat_history
from ai.src.agents.qa_automation.agent.llm_agent import run_agent
from ai.src.agents.qa_automation.api.schemas.qa_agent import (
    HistoryResponse,
    TalkResponse,
    InitializeResponse,
    StateResponse,
    UpdateStateRequest,
    RerunResponse,
    SessionState
)
from ai.src.agents.qa_automation.services.history_service import (
    get_session_history,
    delete_session_history
)

from ai.src.data.db import get_db

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api/qa-agent", tags=["QA Agent"])

# In-memory session storage
SESSIONS = {}


def merge_captured_data(session_data: dict, captured_data: dict) -> dict:
    """Merge captured data into session, only updating non-None values."""
    for key in ["html_content", "test_cases", "selenium_code", "test_results", "current_url"]:
        if captured_data.get(key) is not None:
            old_value = session_data.get(key)
            session_data[key] = captured_data[key]

            if old_value is None:
                log.info(f"  ✅ Added {key}")
            elif old_value != captured_data[key]:
                log.info(f"  🔄 Updated {key}")

    return session_data


@router.post("/initialize", response_model=InitializeResponse)
def initialize_session():
    """Initialize a new QA agent session."""
    session_id = str(uuid4())
    SESSIONS[session_id] = {
        "agent": create_qa_agent(),
        "test_cases": None,
        "selenium_code": None,
        "test_results": None,
        "html_content": None,
        "current_url": None
    }

    log.info(f"✅ Initialized session: {session_id}")

    return InitializeResponse(
        session_id=session_id,
        state=SessionState(
            html_content=None,
            test_cases=None,
            selenium_code=None,
            test_results=None,
            current_url=None
        )
    )


@router.get("/state/{session_id}", response_model=StateResponse)
def get_session_state(session_id: str):
    """Get current state of a session."""
    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    session = SESSIONS[session_id]

    return StateResponse(
        session_id=session_id,
        state=SessionState(
            html_content=session.get("html_content"),
            test_cases=session.get("test_cases"),
            selenium_code=session.get("selenium_code"),
            test_results=session.get("test_results"),
            current_url=session.get("current_url")
        )
    )


@router.post("/talk/{session_id}", response_model=TalkResponse)
async def talk_to_agent(session_id: str, user_input: str = Form(...)):
    """Send message to agent and get response with state updates."""
    log.info(f"📨 Message from {session_id}: {user_input[:100]}...")

    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    # Get chat history
    chat_history = get_chat_history(session_id)
    previous_messages = chat_history.messages

    # Add current user message
    current_message = HumanMessage(content=user_input)
    all_messages = previous_messages + [current_message]

    # Get agent
    agent = SESSIONS[session_id]["agent"]

    # Run agent with tool interception
    log.info(f"🤖 Running agent for session {session_id}...")
    loop = asyncio.get_event_loop()

    result = await loop.run_in_executor(
        None,
        partial(run_agent, agent, all_messages)
    )

    assistant_message = result["messages"][-1].content
    captured_data = result["captured_data"]

    log.info(f"✅ Captured: {result['summary']}")

    # Merge captured data into session
    SESSIONS[session_id] = merge_captured_data(SESSIONS[session_id], captured_data)

    # Save to history
    chat_history.add_user_message(user_input)
    chat_history.add_ai_message(assistant_message)

    return TalkResponse(
        session_id=session_id,
        response=assistant_message,
        test_cases=SESSIONS[session_id].get("test_cases"),
        selenium_code=SESSIONS[session_id].get("selenium_code"),
        test_results=SESSIONS[session_id].get("test_results"),
        html_content=SESSIONS[session_id].get("html_content"),
        current_url=SESSIONS[session_id].get("current_url")
    )


@router.get("/history/{session_id}", response_model=HistoryResponse)
def get_history(session_id: str, db: Session = Depends(get_db)):
    """Retrieve conversation history."""
    return get_session_history(session_id, db)


@router.delete("/history/{session_id}")
def delete_history(session_id: str, db: Session = Depends(get_db)):
    """Delete conversation history and session."""
    if session_id in SESSIONS:
        del SESSIONS[session_id]
        log.info(f"🗑️ Deleted session {session_id}")

    return delete_session_history(session_id, db)


@router.post("/rerun/{session_id}", response_model=RerunResponse)
async def rerun_test(session_id: str, payload: dict, db: Session = Depends(get_db)):
    """Rerun test with modified Selenium code."""
    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Session not found")

    updated_code = payload.get("selenium_code")
    test_cases = payload.get("test_cases") or SESSIONS[session_id].get("test_cases")

    if not updated_code:
        raise HTTPException(status_code=400, detail="Missing selenium_code")

    # Update session
    SESSIONS[session_id]["selenium_code"] = updated_code
    if test_cases:
        SESSIONS[session_id]["test_cases"] = test_cases

    # Prepare execution message
    run_message = HumanMessage(
        content=f"Execute this Selenium code and generate a detailed test report:\n\n```python\n{updated_code}\n```"
    )

    # Get history and run agent
    chat_history = get_chat_history(session_id)
    previous_messages = chat_history.messages

    log.info(f"🔄 Rerunning test for session {session_id}...")
    loop = asyncio.get_event_loop()

    result = await loop.run_in_executor(
        None,
        partial(run_agent, SESSIONS[session_id]["agent"], previous_messages + [run_message])
    )

    output_text = result["messages"][-1].content
    captured_data = result["captured_data"]

    # Merge results
    SESSIONS[session_id] = merge_captured_data(SESSIONS[session_id], captured_data)

    # Save to history
    chat_history.add_user_message(f"Rerun with modified code:\n```python\n{updated_code}\n```")
    chat_history.add_ai_message(output_text)

    return RerunResponse(
        session_id=session_id,
        results=output_text,
        selenium_code=updated_code,
        test_cases=test_cases,
        state=SessionState(
            html_content=SESSIONS[session_id].get("html_content"),
            test_cases=SESSIONS[session_id].get("test_cases"),
            selenium_code=SESSIONS[session_id].get("selenium_code"),
            test_results=SESSIONS[session_id].get("test_results"),
            current_url=SESSIONS[session_id].get("current_url")
        )
    )


@router.post("/update-state/{session_id}", response_model=StateResponse)
def update_state_manually(session_id: str, payload: UpdateStateRequest):
    """Manually update session state."""
    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Session not found")

    # Update provided fields
    for field in ["html_content", "test_cases", "selenium_code", "test_results", "current_url"]:
        value = getattr(payload, field)
        if value is not None:
            SESSIONS[session_id][field] = value

    log.info(f"✏️ Manually updated state for {session_id}")

    return StateResponse(
        session_id=session_id,
        state=SessionState(
            html_content=SESSIONS[session_id].get("html_content"),
            test_cases=SESSIONS[session_id].get("test_cases"),
            selenium_code=SESSIONS[session_id].get("selenium_code"),
            test_results=SESSIONS[session_id].get("test_results"),
            current_url=SESSIONS[session_id].get("current_url")
        )
    )