# ai/src/agents/bank_chat/api/schemas/bank_agent.py
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime


class Message(BaseModel):
    """Individual message in conversation history"""
    role: str  # "user" or "assistant"
    content: str
    file: Optional[dict] = None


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
    has_uploaded_file: bool = False


class ConversationListResponse(BaseModel):
    """Paginated list of conversations"""
    conversations: List[ConversationResponse]
    total: int
    limit: int
    offset: int


class ChatResponse(BaseModel):
    """Response from chat endpoints"""
    conversation_id: str
    response: str
    file_received: bool = False
