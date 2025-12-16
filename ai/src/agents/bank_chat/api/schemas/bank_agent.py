# ai/src/agents/bank_chat/api/schemas/bank_agent.py
from pydantic import BaseModel
from typing import List


class Message(BaseModel):
    """Individual message in conversation history"""
    role: str  # "user" or "assistant"
    content: str


class HistoryResponse(BaseModel):
    """Response containing conversation history"""
    session_id: str
    messages: List[Message]


class InitSessionRequest(BaseModel):
    """Request model for initializing a session"""
    user_id: str
