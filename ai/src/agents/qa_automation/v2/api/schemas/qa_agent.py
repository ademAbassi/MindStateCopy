# ai/src/agents/qa_automation/v2/api/schemas/qa_agent.py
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


class TalkResponseV2(BaseModel):
    """Response from v2 talk endpoint with state tracking"""
    session_id: str
    response: str
    test_cases: Optional[List[Dict[str, Any]]] = None
    test_results: Optional[List[Dict[str, Any]]] = None
    version: str = "v2"
