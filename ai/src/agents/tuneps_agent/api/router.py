# ai/src/agents/tuneps_agent/api/router.py
"""
FastAPI Router for TUNEPS Agent endpoints.
Provides chat, scraping, and tender management APIs.
"""
from typing import Optional
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func

from .schemas import (
    ChatRequest, ChatResponse,
    ScrapeRequest, ScrapeResponse,
    TenderListResponse, TenderSummary, TenderDetail,
    StatsResponse,
)
from ..db.models import Tender, ScrapingLog
from ..services.agent import chat_with_tuneps, get_chat_history
from ..services.scraper import run_full_scrape
from ..services.qdrant_service import TunepsQdrantService
from ..utils.logger import log

from ai.src.data.db import get_db


router = APIRouter(prefix="/tuneps", tags=["TUNEPS Agent"])


# =============================================================================
# Chat Endpoint
# =============================================================================

@router.post("/chat", response_model=ChatResponse)
async def chat(
    request: ChatRequest,
    db: Session = Depends(get_db)
):
    """
    Chat with the TUNEPS RAG agent.
    
    Send a natural language query about public tenders and receive
    AI-generated responses based on indexed tender data.
    """
    conversation_id = request.conversation_id or str(uuid4())
    
    log.info(f"[API] Chat request: conversation={conversation_id}")
    
    result = await chat_with_tuneps(
        conversation_id=conversation_id,
        user_message=request.message,
        streaming=False
    )
    
    if "error" in result:
        raise HTTPException(status_code=500, detail=result["error"])
    
    return ChatResponse(
        response=result["response"],
        conversation_id=conversation_id
    )


# =============================================================================
# Scraping Endpoint (scrapes + indexes automatically)
# =============================================================================

@router.post("/scrape", response_model=ScrapeResponse)
def trigger_scrape(
    request: ScrapeRequest = None,
    db: Session = Depends(get_db)
):
    """
    Trigger tender scraping from TUNEPS.tn.
    
    Scrapes tenders and automatically indexes them into Qdrant for RAG search.
    If max_pages is not provided, scrapes ALL available pages.
    """
    max_pages = request.max_pages if request else None
    log.info(f"[API] Scrape request: max_pages={max_pages} (None = all pages)")
    
    # Run scraping (synchronous with Selenium)
    stats = run_full_scrape(db, max_pages=max_pages)
    
    return ScrapeResponse(
        status="completed" if not stats.get("errors") else "completed_with_errors",
        pages_scraped=stats["pages_scraped"],
        tenders_found=stats["tenders_found"],
        tenders_new=stats["tenders_new"],
        tenders_updated=stats["tenders_updated"],
        tenders_indexed=stats.get("tenders_indexed", 0),
        errors=stats.get("errors", [])
    )


@router.get("/scrape/status")
async def get_scrape_status(db: Session = Depends(get_db)):
    """Get the status of the last scraping run."""
    last_log = db.query(ScrapingLog).order_by(
        ScrapingLog.started_at.desc()
    ).first()
    
    if not last_log:
        return {"status": "never_run"}
    
    return {
        "status": last_log.status,
        "started_at": last_log.started_at,
        "completed_at": last_log.completed_at,
        "pages_scraped": last_log.pages_scraped,
        "tenders_found": last_log.tenders_found,
        "tenders_new": last_log.tenders_new,
        "tenders_updated": last_log.tenders_updated,
        "error_message": last_log.error_message,
    }


# =============================================================================
# Tender Listing Endpoints
# =============================================================================

@router.get("/tenders", response_model=TenderListResponse)
async def list_tenders(
    page: int = 1,
    page_size: int = 20,
    category: Optional[str] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """List all tenders with pagination and filters."""
    query = db.query(Tender)
    
    if category:
        query = query.filter(Tender.category == category)
    if status:
        query = query.filter(Tender.status == status)
    
    total = query.count()
    
    tenders = query.order_by(Tender.publication_date.desc()).offset(
        (page - 1) * page_size
    ).limit(page_size).all()
    
    items = [
        TenderSummary(
            id=t.id,
            reference=t.reference,
            title=t.title,
            organization=t.organization,
            category=t.category,
            deadline=t.deadline,
            publication_date=t.publication_date,
            estimated_value=t.estimated_value,
            status=t.status,
            indexed=t.indexed,
        )
        for t in tenders
    ]
    
    return TenderListResponse(
        total=total,
        items=items,
        page=page,
        page_size=page_size
    )


@router.get("/tenders/{tender_id}", response_model=TenderDetail)
async def get_tender(tender_id: str, db: Session = Depends(get_db)):
    """Get detailed information about a specific tender."""
    tender = db.query(Tender).filter(
        (Tender.id == tender_id) | (Tender.reference == tender_id)
    ).first()
    
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found")
    
    return TenderDetail(
        id=tender.id,
        reference=tender.reference,
        title=tender.title,
        organization=tender.organization,
        category=tender.category,
        subcategory=tender.subcategory,
        deadline=tender.deadline,
        publication_date=tender.publication_date,
        opening_date=tender.opening_date,
        currency=tender.currency,
        documents_required=tender.documents_required,
        url=tender.url,
        region=tender.region,
        status=tender.status,
        indexed=tender.indexed,
        created_at=tender.created_at,
        updated_at=tender.updated_at,
    )


@router.delete("/tenders/{tender_id}")
async def delete_tender(tender_id: str, db: Session = Depends(get_db)):
    """Delete a tender and its vectors."""
    tender = db.query(Tender).filter(
        (Tender.id == tender_id) | (Tender.reference == tender_id)
    ).first()
    
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found")
    
    # Delete vectors from Qdrant
    TunepsQdrantService.delete_tender_vectors(tender.reference)
    
    # Delete from database
    db.delete(tender)
    db.commit()
    
    return {"status": "deleted", "reference": tender.reference}


# =============================================================================
# Stats Endpoint
# =============================================================================

@router.get("/stats", response_model=StatsResponse)
async def get_stats(db: Session = Depends(get_db)):
    """Get statistics about scraped and indexed tenders."""
    total_tenders = db.query(Tender).count()
    indexed_tenders = db.query(Tender).filter(Tender.indexed == True).count()
    active_tenders = db.query(Tender).filter(Tender.status == "active").count()
    
    # Get vector count
    qdrant_stats = TunepsQdrantService.get_collection_stats()
    vector_count = qdrant_stats.get("vectors_count", 0)
    
    # Get last scrape
    last_log = db.query(ScrapingLog).order_by(
        ScrapingLog.started_at.desc()
    ).first()
    
    # Get category counts
    category_counts = db.query(
        Tender.category, func.count(Tender.id)
    ).group_by(Tender.category).all()
    
    categories = {cat or "Non catégorisé": count for cat, count in category_counts}
    
    return StatsResponse(
        total_tenders=total_tenders,
        indexed_tenders=indexed_tenders,
        active_tenders=active_tenders,
        vector_count=vector_count,
        last_scrape=last_log.started_at if last_log else None,
        categories=categories
    )


# =============================================================================
# Conversation History Endpoints
# =============================================================================

@router.get("/conversations/{conversation_id}/history")
async def get_conversation_history(conversation_id: str):
    """Get the history of a conversation."""
    chat_history = get_chat_history(conversation_id)
    messages = chat_history.messages
    
    return {
        "conversation_id": conversation_id,
        "messages": [
            {
                "role": "user" if hasattr(m, "type") and m.type == "human" else "assistant",
                "content": m.content
            }
            for m in messages
        ]
    }


@router.delete("/conversations/{conversation_id}")
async def delete_conversation(conversation_id: str):
    """Delete a conversation history."""
    chat_history = get_chat_history(conversation_id)
    chat_history.clear()
    
    return {"status": "deleted", "conversation_id": conversation_id}
