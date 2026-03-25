"""
CRM Agent API — Pydantic Schemas.
"""
from typing import Optional
from pydantic import BaseModel, Field


class CRMChatRequest(BaseModel):
    message: str = Field(..., description="User message")
    streaming: bool = Field(True, description="Enable SSE streaming (default: True)")
    user_id: Optional[str] = Field(None, description="User ID to associate with chat history")


class CRMChatResponse(BaseModel):
    session_id: str = Field(..., description="Session ID to use for subsequent messages")
    reply: str = Field(..., description="CRM agent response")


class CRMWhatsAppReportResponse(BaseModel):
    status: str = Field(..., description="Report status (ok/error)")
    message: str = Field(..., description="Result message")
    deals_count: int = Field(0, description="Number of urgent deals identified")
