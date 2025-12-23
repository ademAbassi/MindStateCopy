# ai/src/agents/qa_automation/api/routes/qa_routes.py
from typing import Annotated, Optional
import logging
import asyncio
from functools import partial
import re
import json

from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Depends
from pydantic import BeforeValidator
from pydantic.json_schema import SkipJsonSchema
from sqlalchemy.orm import Session
from uuid import uuid4

from langchain_core.messages import HumanMessage

from ai.src.agents.qa_automation.services.agent import create_qa_agent, run_agent, get_chat_history, empty_str_to_none
from ai.src.agents.qa_automation.services.history_service import get_session_history, delete_session_history
from ai.src.agents.qa_automation.services.state_extractor import update_session_state
from ai.src.agents.qa_automation.api.schemas.qa_agent import (
    HistoryResponse,
    TalkResponse,
    InitializeResponse,
    StateResponse,
    UpdateStateRequest,
    RerunResponse,
    SessionState
)
from ai.src.agents.qa_automation.services.history_service import add_message_to_history

from ai.src.data.db import get_db

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api/qa-agent", tags=["QA Agent"])

# In-memory store for agent instances
SESSIONS = {}


# ============================================================================
# HELPER FUNCTIONS FOR STATE EXTRACTION
# ============================================================================

def extract_html_from_response(response: str) -> Optional[str]:
    """Extract fetched HTML from agent response."""
    html_patterns = [
        r'--- HTML CONTENT ---\s*(.*?)\s*--- END HTML CONTENT ---',
        r'```html\s*(.*?)\s*```',
        r'<html.*?</html>',
        r'<!DOCTYPE html>.*?</html>'
    ]

    for pattern in html_patterns:
        match = re.search(pattern, response, re.DOTALL | re.IGNORECASE)
        if match:
            html = match.group(1).strip()
            if len(html) > 100:  # Ensure it's substantial content
                return html

    return None


def extract_test_cases_from_response(response: str) -> Optional[list]:
    """Extract test cases JSON from agent response."""
    json_match = re.search(
        r'--- RAW JSON \(for downstream tools\) ---\s*(\{.*?\})\s*(?:---|$)',
        response,
        re.DOTALL
    )

    if json_match:
        try:
            data = json.loads(json_match.group(1))
            if 'test_cases' in data and isinstance(data['test_cases'], list):
                return data['test_cases']
        except json.JSONDecodeError as e:
            log.warning(f"Failed to parse test cases JSON: {e}")

    return None


def extract_selenium_code_from_response(response: str) -> Optional[str]:
    """Extract Selenium code from agent response."""
    code_patterns = [
        r'```python\s*(.*?)\s*```',
        r'--- GENERATED CODE ---\s*(.*?)\s*--- END CODE ---',
    ]

    for pattern in code_patterns:
        match = re.search(pattern, response, re.DOTALL)
        if match:
            code = match.group(1).strip()
            # Verify it's Selenium code
            if ('selenium' in code.lower() or 'webdriver' in code.lower()) and len(code) > 50:
                return code

    return None


def extract_test_results_from_response(response: str) -> Optional[dict]:
    """Extract test execution results from agent response."""
    result_indicators = ['Test Execution Report', 'Test Results', '✅ PASSED', '❌ FAILED']

    if any(indicator in response for indicator in result_indicators):
        # Try to extract JSON results
        json_match = re.search(
            r'--- EXECUTION RESULT JSON ---\s*(\{.*?\})\s*--- END JSON ---',
            response,
            re.DOTALL
        )

        if json_match:
            try:
                return json.loads(json_match.group(1))
            except json.JSONDecodeError:
                pass

        # Return basic result info
        return {
            "status": "PASSED" if any(x in response for x in ["✅ PASSED", "Test completed successfully"]) else "FAILED",
            "full_report": response
        }

    return None


def extract_current_url_from_input(user_input: str) -> Optional[str]:
    """Extract URL from user input."""
    url_match = re.search(r'https?://[^\s]+', user_input)
    return url_match.group(0) if url_match else None


def update_session_state_enhanced(session_data: dict, agent_response: str, user_input: str = "") -> dict:
    """
    Enhanced state extraction that updates all tracked fields.

    Args:
        session_data: Current session data
        agent_response: Agent's response text
        user_input: User's input text (for URL extraction)

    Returns:
        Updated session data
    """
    # Extract URL from user input if present
    url = extract_current_url_from_input(user_input)
    if url:
        session_data['current_url'] = url
        log.info(f"Extracted URL: {url}")

    # Extract HTML if present
    html = extract_html_from_response(agent_response)
    if html:
        session_data['html_content'] = html
        log.info(f"Extracted HTML content ({len(html)} chars)")

    # Extract test cases if present
    test_cases = extract_test_cases_from_response(agent_response)
    if test_cases:
        session_data['test_cases'] = test_cases
        log.info(f"Extracted {len(test_cases)} test cases")

    # Extract Selenium code if present
    selenium_code = extract_selenium_code_from_response(agent_response)
    if selenium_code:
        session_data['selenium_code'] = selenium_code
        log.info(f"Extracted Selenium code ({len(selenium_code)} chars)")

    # Extract test results if present
    test_results = extract_test_results_from_response(agent_response)
    if test_results:
        session_data['test_results'] = test_results
        log.info(f"Extracted test results: {test_results.get('status', 'UNKNOWN')}")

    return session_data


# ============================================================================
# ENDPOINTS
# ============================================================================

@router.post("/initialize", response_model=InitializeResponse)
def initialize_session():
    """
    Initialize a new QA agent session and return the session ID.

    BACKWARD COMPATIBLE: Returns session_id as before, plus optional state field.
    """
    session_id = str(uuid4())
    SESSIONS[session_id] = {
        "agent": create_qa_agent(),
        "test_cases": None,  # Stores generated test cases
        "selenium_code": None,  # Stores generated Selenium code
        "test_results": None,  # Stores test execution results
        "html_content": None,  # NEW: Stores fetched HTML
        "current_url": None  # NEW: Stores current URL being tested
    }

    log.info(f"Initialized new session: {session_id}")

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
    """
    Get current state of a session without running the agent.

    NEW ENDPOINT: Returns all tracked state variables.
    Useful for polling or checking current state.
    """
    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    session_data = SESSIONS[session_id]

    return StateResponse(
        session_id=session_id,
        state=SessionState(
            html_content=session_data.get("html_content"),
            test_cases=session_data.get("test_cases"),
            selenium_code=session_data.get("selenium_code"),
            test_results=session_data.get("test_results"),
            current_url=session_data.get("current_url")
        )
    )


@router.post("/talk/{session_id}", response_model=TalkResponse)
async def talk_to_agent(
        session_id: str,
        user_input: str = Form(...),
):
    """
    Send a message to the QA agent and receive a response.

    BACKWARD COMPATIBLE: Returns all original fields plus new optional fields.
    Existing UI code will work without modifications.
    """
    log.info(f"Received message from session {session_id}: {user_input[:50]}...")

    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    # Get chat history from database
    chat_history = get_chat_history(session_id)

    message_content = user_input

    # Load all previous messages from database
    previous_messages = chat_history.messages

    # Add current user message
    current_user_message = HumanMessage(content=message_content)
    all_messages = previous_messages + [current_user_message]

    # Get agent from session
    agent = SESSIONS[session_id]["agent"]

    # Run agent in thread pool to avoid blocking the event loop
    log.info(f"Running agent for session {session_id}...")
    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(
        None,
        partial(run_agent, agent, all_messages)
    )

    assistant_message = result["messages"][-1].content
    log.info(f"Agent execution completed for session {session_id}")

    # Enhanced state extraction (replaces old update_session_state call)
    SESSIONS[session_id] = update_session_state_enhanced(
        SESSIONS[session_id],
        assistant_message,
        user_input
    )

    # Save user message and AI response to database
    chat_history.add_user_message(user_input)
    chat_history.add_ai_message(assistant_message)

    # Return response with all state fields (new fields are optional)
    return TalkResponse(
        session_id=session_id,
        response=assistant_message,
        test_cases=SESSIONS[session_id].get("test_cases"),
        selenium_code=SESSIONS[session_id].get("selenium_code"),
        test_results=SESSIONS[session_id].get("test_results"),
        html_content=SESSIONS[session_id].get("html_content"),  # NEW
        current_url=SESSIONS[session_id].get("current_url")  # NEW
    )


@router.get("/history/{session_id}", response_model=HistoryResponse)
def get_history(session_id: str, db: Session = Depends(get_db)):
    """
    Retrieve conversation history for a session.

    UNCHANGED: Kept exactly as before for backward compatibility.
    """
    return get_session_history(session_id, db)


@router.delete("/history/{session_id}")
def delete_history(session_id: str, db: Session = Depends(get_db)):
    """
    Delete conversation history for a session.

    ENHANCED: Also removes session from memory if present.
    """
    if session_id in SESSIONS:
        del SESSIONS[session_id]
        log.info(f"Deleted session {session_id} from memory")

    return delete_session_history(session_id, db)


@router.post("/rerun/{session_id}", response_model=RerunResponse)
async def rerun_test(session_id: str, payload: dict, db: Session = Depends(get_db)):
    """
    Rerun test with modified Selenium code.

    BACKWARD COMPATIBLE: Returns all original fields plus optional state field.
    """
    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Session not found")

    updated_code = payload.get("selenium_code")
    test_cases = payload.get("test_cases") or SESSIONS[session_id].get("test_cases")

    if updated_code is None:
        raise HTTPException(status_code=400, detail="Missing selenium_code")

    # Get agent from session
    agent = SESSIONS[session_id]["agent"]

    # Update Selenium code in session
    SESSIONS[session_id]["selenium_code"] = updated_code
    if test_cases:
        SESSIONS[session_id]["test_cases"] = test_cases

    # Prepare message to run the updated code
    run_message = HumanMessage(
        content=f"Execute this Selenium code and generate a detailed test report:\n\n```python\n{updated_code}\n```"
    )

    # Get chat history
    chat_history = get_chat_history(session_id)
    previous_messages = chat_history.messages

    # Run agent with updated code
    log.info(f"Rerunning test for session {session_id}...")
    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(
        None,
        partial(run_agent, agent, previous_messages + [run_message])
    )

    output_text = result["messages"][-1].content

    # Extract test results from response
    test_results = extract_test_results_from_response(output_text)
    if test_results:
        SESSIONS[session_id]["test_results"] = test_results

    # Save to chat history
    chat_history.add_user_message(f"Rerun with modified code:\n```python\n{updated_code}\n```")
    chat_history.add_ai_message(output_text)

    # Return with backward compatible structure plus optional state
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
    """
    Manually update session state.

    NEW ENDPOINT: Allows UI to update specific state fields without running agent.
    Useful for advanced workflows or manual corrections.
    """
    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Session not found")

    # Update only provided fields
    if payload.html_content is not None:
        SESSIONS[session_id]["html_content"] = payload.html_content

    if payload.test_cases is not None:
        SESSIONS[session_id]["test_cases"] = payload.test_cases

    if payload.selenium_code is not None:
        SESSIONS[session_id]["selenium_code"] = payload.selenium_code

    if payload.test_results is not None:
        SESSIONS[session_id]["test_results"] = payload.test_results

    if payload.current_url is not None:
        SESSIONS[session_id]["current_url"] = payload.current_url

    log.info(f"Manually updated state for session {session_id}")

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