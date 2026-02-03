# ai/src/agents/finance_agent/api/schemas/chat_schema.py
from pydantic import BaseModel, Field, HttpUrl
from typing import Optional, Dict, Any
from ai.src.agents.finance_agent.api.schemas.kpi_schema import KpiResponse

class ChatRequest(BaseModel):
    user_query: str
    file_url: Optional[HttpUrl] = None
    session_id: str

class CustomKpiResult(BaseModel):
    """Schema for custom KPI calculation results."""
    success: bool = Field(description="Whether the calculation succeeded")
    kpi_name: str = Field(description="Name/description of the custom KPI")
    result: Dict[str, Any] = Field(description="Calculation result (can be single value or structured data)")
    sql_query: Optional[str] = Field(None, description="SQL query used for calculation (for transparency)")
    timestamp: str = Field(description="When the calculation was performed")
    error: Optional[str] = Field(None, description="Error message if calculation failed")

class ChatResult(BaseModel):
    kpis: Optional[KpiResponse] = None
    custom_kpi: Optional[CustomKpiResult] = None  # NEW: Support for custom KPI results
    summary: Optional[str] = None
    pdf_url: Optional[HttpUrl] = None
    response: Optional[str] = None

class ChatResponse(BaseModel):
    task: str
    result: ChatResult
    session_id: str