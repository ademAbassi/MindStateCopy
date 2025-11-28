# ai/src/agents/legal_agent/api/schemas/legal_agent.py
from pydantic import BaseModel
from typing import List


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
