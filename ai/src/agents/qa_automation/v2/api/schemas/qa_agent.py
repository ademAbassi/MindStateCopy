# ai/src/agents/qa_automation/v2/api/schemas/qa_agent.py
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


class TalkResponseV2(BaseModel):
    """Response from v2 talk endpoint with state tracking"""
    session_id: str
    response: str
    test_cases: Optional[List[Dict[str, Any]]] = None
    test_results: Optional[List[Dict[str, Any]]] = None
    version: str = "v2"


class ConversationResponseV2(BaseModel):
    """Single conversation metadata for V2"""
    id: str
    user_id: str
    title: Optional[str] = None
    target_url: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class ConversationListResponseV2(BaseModel):
    """Paginated list of V2 conversations"""
    conversations: List[ConversationResponseV2]
    total: int
    limit: int
    offset: int


class ChatResponseV2(BaseModel):
    """Response from v2 persistent chat endpoints"""
    conversation_id: str
    response: str
    test_cases: Optional[List[Dict[str, Any]]] = None
    test_results: Optional[List[Dict[str, Any]]] = None
    version: str = "v2"
