# ai/src/agents/finance_agent/api/schemas/chat_schema.py
from pydantic import BaseModel, Field, HttpUrl
from typing import Optional
from ai.src.agents.finance_agent.api.schemas.kpi_schema import KpiResponse

class ChatRequest(BaseModel):
    user_query: str
    file_url: Optional[HttpUrl] = None
    session_id: str

class ChatResult(BaseModel):
    kpis: Optional[KpiResponse] = None
    summary: Optional[str] = None
    pdf_url: Optional[HttpUrl] = None
    response: Optional[str] = None

class ChatResponse(BaseModel):
    task: str
    result: ChatResult
    session_id: str