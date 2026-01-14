# ai/src/agents/legal_agent/api/schemas/legal_agent.py
from datetime import datetime
from pydantic import BaseModel
from typing import List, Optional

# ============================================================================
# Legacy Schemas (V1 - will be removed in Phase 4)
# ============================================================================

class SessionCreateRequest(BaseModel):
    """ Request to create a new session """
    user_id: str


class ChatRequest(BaseModel):
    """ Request to chat within a session """
    message: str


class Message(BaseModel):
    """Individual message in conversation history"""
    role: str  # "user" or "assistant"
    content: str


class HistoryResponse(BaseModel):
    """Response containing conversation history"""
    session_id: str
    messages: List[Message]


# ============================================================================
# V2 Schemas (New - Database-backed conversations)
# ============================================================================

class ChatRequestV2(BaseModel):
    """Request to chat in a conversation"""
    user_id: str
    message: str
    streaming: Optional[bool] = False


class ChatResponseV2(BaseModel):
    """Response from chat endpoint"""
    conversation_id: str
    response: str
    stage: str
    filename: Optional[str] = None


class ConversationResponse(BaseModel):
    """Single conversation in list"""
    id: str
    user_id: str
    title: Optional[str]
    stage: str
    created_at: datetime
    updated_at: datetime


class ConversationListResponse(BaseModel):
    """Response containing list of conversations"""
    conversations: List[ConversationResponse]
    total: int
    limit: int
    offset: int


class MessageV2(BaseModel):
    """Individual message in conversation history"""
    role: str  # "user" or "assistant"
    content: str


class HistoryResponseV2(BaseModel):
    """Response containing conversation history"""
    conversation_id: str
    messages: List[MessageV2]
