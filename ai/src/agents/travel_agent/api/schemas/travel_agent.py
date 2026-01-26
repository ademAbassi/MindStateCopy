# ai/src/agents/travel_agent/api/schemas/travel_agent.py
from uuid import UUID

from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime


class Message(BaseModel):
    """Individual message in conversation history"""
    role: str  # "user" or "assistant"
    content: str


class HistoryResponse(BaseModel):
    """Response containing conversation history"""
    conversation_id: str
    messages: List[Message]
    count: int


# --- Conversation Schemas ---

class ConversationResponse(BaseModel):
    """Single conversation metadata"""
    id: str
    user_id: str
    title: Optional[str]
    created_at: Optional[datetime]
    updated_at: Optional[datetime]


class ConversationListResponse(BaseModel):
    """Paginated list of conversations"""
    conversations: List[ConversationResponse]
    total: int
    limit: int
    offset: int


class ChatRequest(BaseModel):
    user_id: str
    message: str
    streaming: bool = False
    client_id: str | None = None

class ChatResponse(BaseModel):
    """Response from chat endpoints"""
    conversation_id: UUID
    response: str
