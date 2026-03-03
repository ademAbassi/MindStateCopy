# ai/src/agents/finance_agent2/api/schemas/finance_agent.py
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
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
    charts: Optional[List['ChartData']] = None  # All charts generated in this conversation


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


class ChartData(BaseModel):
    """Chart data returned with responses"""
    id: str
    type: str  # bar, line, pie, scatter, histogram, heatmap, box
    title: str
    plotly_json: str  # JSON string for Plotly rendering


class RagSource(BaseModel):
    """A source document cited by RAG retrieval"""
    filename: str


class ChatResponse(BaseModel):
    """Response from chat endpoints"""
    conversation_id: str
    response: str
    file_received: bool = False
    kpis: Optional[Dict[str, Any]] = None
    charts: Optional[List[ChartData]] = None  # Charts generated in this response
    sources: Optional[List[RagSource]] = None  # RAG source documents cited


# --- Financial Data Schemas ---

class FinancialSummary(BaseModel):
    """Summary of financial data"""
    total_positive: float
    total_negative: float
    net_total: float
    total_transactions: int


class FileUploadResponse(BaseModel):
    """Response after file upload and processing"""
    conversation_id: str
    file_id: int
    filename: str
    total_rows: int
    columns: List[str]
    summary: FinancialSummary


class KPIResponse(BaseModel):
    """KPI calculation response"""
    conversation_id: str
    kpis: Dict[str, Any]
    calculation_date: datetime
