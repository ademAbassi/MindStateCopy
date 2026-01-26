# ai/src/agents/tuneps_agent/api/schemas.py
"""
Pydantic schemas for TUNEPS API endpoints.
"""
from typing import Optional, List, Dict
from datetime import datetime
from pydantic import BaseModel, Field


# =============================================================================
# Chat Schemas
# =============================================================================

class ChatRequest(BaseModel):
    """Request body for chat endpoint."""
    message: str = Field(..., description="User message/query")
    conversation_id: Optional[str] = Field(None, description="Existing conversation ID")


class ChatResponse(BaseModel):
    """Response from chat endpoint."""
    response: str
    conversation_id: str
    error: Optional[str] = None


# =============================================================================
# Scraping Schemas
# =============================================================================

class ScrapeRequest(BaseModel):
    """Request body for scraping endpoint."""
    max_pages: Optional[int] = Field(None, description="Maximum pages to scrape. If not provided, scrapes all pages.")


class ScrapeResponse(BaseModel):
    """Response from scraping endpoint (includes auto-indexing stats)."""
    status: str
    pages_scraped: int
    tenders_found: int
    tenders_new: int
    tenders_updated: int
    tenders_indexed: int = 0
    errors: List[str] = []


# =============================================================================
# Tender Schemas
# =============================================================================

class TenderSummary(BaseModel):
    """Summary of a tender for listing."""
    id: str
    reference: str
    title: str
    organization: Optional[str]
    category: Optional[str]
    deadline: Optional[datetime]
    publication_date: Optional[datetime]
    status: str = "active"
    indexed: bool = False


class TenderDetail(TenderSummary):
    """Full tender details."""
    subcategory: Optional[str]
    opening_date: Optional[datetime]
    currency: str = "TND"
    documents_required: Optional[str]
    url: Optional[str]
    region: Optional[str]
    raw_content: Optional[str]
    created_at: Optional[datetime]
    updated_at: Optional[datetime]


class TenderListResponse(BaseModel):
    """Response for tender listing."""
    total: int
    items: List[TenderSummary]
    page: int
    page_size: int


# =============================================================================
# Stats Schemas
# =============================================================================

class StatsResponse(BaseModel):
    """Response for stats endpoint."""
    total_tenders: int
    indexed_tenders: int
    active_tenders: int
    vector_count: int
    last_scrape: Optional[datetime]
    categories: Dict[str, int] = {}
