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
    # Identification
    id: str
    reference: str
    title: str
    
    # Organization
    organization: Optional[str] = None
    
    # Classification
    category: Optional[str] = None
    subcategory: Optional[str] = None
    classification_produit: Optional[str] = None
    
    # Dates (CRITICAL)
    publication_date: Optional[datetime] = None
    deadline: Optional[datetime] = None
    opening_date: Optional[datetime] = None
    
    # Location
    region: Optional[str] = None
    
    # Financial
    total_cautionnement: Optional[float] = None
    total_cautionnement_currency: str = "TND"
    
    # Structure
    nombre_lots: Optional[int] = None
    
    # Flags
    possibilite_groupement: Optional[bool] = None
    marche_cadre: Optional[bool] = None
    
    # Links
    url: Optional[str] = None
    
    # Status
    status: str = "active"
    indexed: bool = False


class LotSummary(BaseModel):
    """Summary of a tender lot/article."""
    id: str
    lot_number: int
    objet: Optional[str] = None
    type_evaluation: Optional[str] = None
    type_cautionnement: Optional[str] = None
    cautionnement_amount: Optional[float] = None
    cautionnement_currency: str = "TND"


class TenderDetail(TenderSummary):
    """Full tender details with all scraped fields and lots."""
    # Additional fields not in summary
    subcategory: Optional[str] = None
    opening_date: Optional[datetime] = None
    currency: str = "TND"
    documents_required: Optional[str] = None
    raw_content: Optional[str] = None
    
    # Tender process details
    mode_passation: Optional[str] = None
    source_financement: Optional[str] = None
    nature_prix: Optional[str] = None
    methodologie_evaluation: Optional[str] = None
    
    # Financial details
    duree_validite: Optional[int] = None
    prix_cahier_charges: Optional[float] = None
    type_cautionnement: Optional[str] = None
    
    # Contact info
    responsable: Optional[str] = None
    adresse_reception: Optional[str] = None
    
    # Submission dates
    submission_start_date: Optional[datetime] = None
    
    # Lots
    lots: List[LotSummary] = []
    
    # Timestamps
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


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
