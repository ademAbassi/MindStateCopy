# ai/src/agents/qa_automation/v1/api/schemas/qa_agent.py
from datetime import datetime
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
    """Response from talk endpoint with state tracking"""
    session_id: str
    response: str
    test_cases: Optional[List[Dict[str, Any]]] = None
    selenium_code: Optional[str] = None
    test_results: Optional[List[Dict[str, Any]]] = None


class ConversationResponse(BaseModel):
    """Single conversation metadata"""
    id: str
    user_id: str
    title: Optional[str] = None
    target_url: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class ConversationListResponse(BaseModel):
    """Paginated list of conversations"""
    conversations: List[ConversationResponse]
    total: int
    limit: int
    offset: int


class ChatResponseV2(BaseModel):
    """Response from v2 chat endpoints with persistent state"""
    conversation_id: str
    response: str
    test_cases: Optional[List[Dict[str, Any]]] = None
    selenium_code: Optional[str] = None
    test_results: Optional[List[Dict[str, Any]]] = None
