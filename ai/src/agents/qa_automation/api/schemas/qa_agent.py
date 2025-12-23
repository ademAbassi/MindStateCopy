# ai/src/agents/qa_automation/api/schemas/qa_agent.py
from pydantic import BaseModel
from typing import List, Optional, Dict, Any


class Message(BaseModel):
    """Individual message in conversation history"""
    role: str  # "user" or "assistant"
    content: str


class HistoryResponse(BaseModel):
    """Response containing conversation history"""
    session_id: str
    messages: List[Message]


class TalkResponse(BaseModel):
    """
    Response from talk endpoint with state tracking.

    BACKWARD COMPATIBLE: All new fields are optional and default to None.
    Existing UI code will continue to work without modifications.
    """
    session_id: str
    response: str
    # Existing fields (kept for backward compatibility)
    test_cases: Optional[List[Dict[str, Any]]] = None
    selenium_code: Optional[str] = None
    test_results: Optional[List[Dict[str, Any]]] = None

    # NEW FIELDS (all optional for backward compatibility)
    html_content: Optional[str] = None  # Fetched and cleaned HTML
    current_url: Optional[str] = None  # URL being tested


class SessionState(BaseModel):
    """
    Complete session state.
    Useful for GET /state endpoint and other state queries.
    """
    html_content: Optional[str] = None
    test_cases: Optional[List[Dict[str, Any]]] = None
    selenium_code: Optional[str] = None
    test_results: Optional[List[Dict[str, Any]]] = None
    current_url: Optional[str] = None


class InitializeResponse(BaseModel):
    """Response from initialize endpoint"""
    session_id: str
    state: Optional[SessionState] = None  # Optional for backward compatibility


class StateResponse(BaseModel):
    """Response from GET /state endpoint"""
    session_id: str
    state: SessionState


class UpdateStateRequest(BaseModel):
    """Request body for updating state manually"""
    html_content: Optional[str] = None
    test_cases: Optional[List[Dict[str, Any]]] = None
    selenium_code: Optional[str] = None
    test_results: Optional[List[Dict[str, Any]]] = None
    current_url: Optional[str] = None


class RerunResponse(BaseModel):
    """
    Response from rerun endpoint.
    BACKWARD COMPATIBLE: Returns same fields as before plus optional state.
    """
    session_id: str
    results: str  # Keep old field name for compatibility
    selenium_code: str
    test_cases: Optional[List[Dict[str, Any]]] = None

    # NEW FIELD (optional)
    state: Optional[SessionState] = None