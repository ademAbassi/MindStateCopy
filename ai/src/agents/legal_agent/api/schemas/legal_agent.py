# ai/src/agents/legal_agent/api/schemas/legal_agent.py
from pydantic import BaseModel


class SessionCreateRequest(BaseModel):
    """ Request to create a new session """
    user_id: str


class ChatRequest(BaseModel):
    """ Request to chat within a session """
    message: str
