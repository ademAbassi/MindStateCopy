# ai/src/agents/scrapper/api/schemas/tender.py
from datetime import datetime, date
from typing import Optional, List, Any, Dict

from pydantic import BaseModel


# ─── Response Schemas ────────────────────────────────────────────

class TenderSummary(BaseModel):
    """Summary view of a normalized tender for listing endpoints."""
    id: int
    tender_number: str
    buyer: Optional[str] = None
    publication_date: Optional[date] = None
    subject: Optional[str] = None
    submission_deadline: Optional[datetime] = None
    category: Optional[str] = None
    sector: Optional[str] = None
    region: Optional[str] = None
    language: Optional[str] = None
    normalized_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class TenderDetail(BaseModel):
    """Complete tender details (raw + normalized)."""
    id: int
    tender_number: str

    # Normalized fields
    buyer: Optional[str] = None
    publication_date: Optional[date] = None
    subject: Optional[str] = None
    submission_deadline: Optional[datetime] = None
    category: Optional[str] = None
    sector: Optional[str] = None
    region: Optional[str] = None
    estimated_budget: Optional[float] = None
    keywords: Optional[List[str]] = None
    summary_fr: Optional[str] = None
    summary_ar: Optional[str] = None
    language: Optional[str] = None
    detail_fields: Optional[Dict[str, Any]] = None
    normalized_at: Optional[datetime] = None
    llm_model: Optional[str] = None

    # Raw data
    raw_json: Optional[Dict[str, Any]] = None
    detail_json: Optional[Dict[str, Any]] = None
    scraped_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class TenderListResponse(BaseModel):
    """Paginated response for listing tenders."""
    tenders: List[TenderSummary]
    total: int


# ─── Action Responses ────────────────────────────────────────────

class PipelineStepEvent(BaseModel):
    """Represents a single step update in the SSE pipeline stream."""
    step: int
    label: str
    status: str
    data: Optional[Dict[str, Any]] = None



class ScrapeResponse(BaseModel):
    """Response from a scrape trigger."""
    status: str
    total_scraped: int
    new: int
    skipped: int


class NormalizeResponse(BaseModel):
    """Response from a normalization trigger."""
    status: str
    total_pending: int
    normalized: int
    failed: int
    skipped: int = 0


class StatsResponse(BaseModel):
    """Aggregate stats for tenders."""
    total_raw: int
    total_normalized: int
    pending_normalization: int
    by_category: Dict[str, int] = {}
    by_sector: Dict[str, int] = {}
    by_region: Dict[str, int] = {}


class SchedulerStatusResponse(BaseModel):
    """Scheduler state info."""
    enabled: bool
    interval: str
    next_run: Optional[str] = None


class SchedulerToggleResponse(BaseModel):
    """Response from toggling the scheduler."""
    status: str
    enabled: bool
