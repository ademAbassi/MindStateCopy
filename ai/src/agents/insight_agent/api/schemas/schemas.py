# ai/src/agents/insight_agent/api/schemas/schemas.py
from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, field_validator, ConfigDict


class InitializeResponse(BaseModel):
    """Response model for session initialization."""
    session_id: str

    model_config = ConfigDict(extra="forbid", from_attributes=True)


class TalkRequest(BaseModel):
    """Request model for chat messages."""
    session_id: str
    question: str

    model_config = ConfigDict(extra="forbid", from_attributes=True)

    @field_validator("question")
    @classmethod
    def validate_question(cls, v):
        if not v or not v.strip():
            raise ValueError("The question cannot be empty")
        return v


class TalkResponse(BaseModel):
    """Response model for chat messages."""
    answer: str

    model_config = ConfigDict(extra="forbid", from_attributes=True)

    @field_validator("answer")
    @classmethod
    def validate_answer(cls, v):
        if not v or not v.strip():
            raise ValueError("The answer cannot be empty")
        return v


# ============== V2 Schemas (Persistent Storage) ==============

class ConversationResponse(BaseModel):
    """Single conversation metadata"""
    id: str
    user_id: str
    title: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ConversationListResponse(BaseModel):
    """Paginated list of conversations"""
    conversations: List[ConversationResponse]
    total: int
    limit: int
    offset: int


class ChatRequest(BaseModel):
    """Request for V2 chat endpoints"""
    user_id: str
    question: str
    streaming: bool = False

    model_config = ConfigDict(from_attributes=True)


class ChatResponse(BaseModel):
    """Response from V2 chat endpoints"""
    conversation_id: str
    answer: str


class Message(BaseModel):
    """Individual message in conversation history"""
    role: str  # "user" or "assistant"
    content: str


class HistoryResponse(BaseModel):
    """Response containing conversation history"""
    conversation_id: str
    messages: List[Message]

