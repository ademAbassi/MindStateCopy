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


@router.post("/reindex")
def reindex_existing_tenders(
    force: bool = True,
    db: Session = Depends(get_db)
):
    """
    Re-index all existing tenders from PostgreSQL to Qdrant.
    
    Useful when:
    - Qdrant schema has changed
    - Adding new fields to indexing
    - Qdrant data was lost/corrupted
    - Site is down and you want to use existing data
    
    Args:
        force: If True, re-index even already indexed tenders (default: True)
    """
    from ..services.rag_service import TunepsRAGService
    
    log.info(f"[API] Re-indexing request: force={force}")
    
    # Initialize RAG service
    rag_service = TunepsRAGService()
    
    # Re-index all tenders
    stats = rag_service.index_all_tenders(db, force_reindex=force)
    
    # Also index lots for each tender
    tenders = db.query(Tender).all()
    lots_indexed = 0
    
    for tender in tenders:
        try:
            lot_count = rag_service.index_tender_lots(tender.reference, db)
            lots_indexed += lot_count
        except Exception as e:
            log.error(f"Error indexing lots for {tender.reference}: {e}")
    
    log.info(f"[API] Re-indexing completed: {stats['indexed']} tenders, {lots_indexed} lot chunks")
    
    return {
        "status": "completed",
        "tenders_total": stats["total"],
        "tenders_indexed": stats["indexed"],
        "tenders_skipped": stats["skipped"],
        "tenders_errors": stats["errors"],
        "lot_chunks_indexed": lots_indexed,
    }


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
            subcategory=t.subcategory,
            classification_produit=t.classification_produit,
            publication_date=t.publication_date,
            deadline=t.deadline,
            opening_date=t.opening_date,
            region=t.region,
            total_cautionnement=t.total_cautionnement,
            total_cautionnement_currency=t.total_cautionnement_currency or "TND",
            nombre_lots=t.nombre_lots,
            possibilite_groupement=t.possibilite_groupement,
            marche_cadre=t.marche_cadre,
            url=t.url,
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
    """Get detailed information about a specific tender with all fields and lots."""
    from .schemas import LotSummary
    from ..db.models import TenderLot
    
    tender = db.query(Tender).filter(
        (Tender.id == tender_id) | (Tender.reference == tender_id)
    ).first()
    
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found")
    
    # Load lots for this tender
    lots = db.query(TenderLot).filter(
        TenderLot.tender_reference == tender.reference
    ).order_by(TenderLot.lot_number).all()
    
    lot_summaries = [
        LotSummary(
            id=lot.id,
            lot_number=lot.lot_number,
            objet=lot.objet,
            type_evaluation=lot.type_evaluation,
            type_cautionnement=lot.type_cautionnement,
            cautionnement_amount=lot.cautionnement_amount,
            cautionnement_currency=lot.cautionnement_currency or "TND",
        )
        for lot in lots
    ]
    
    return TenderDetail(
        id=tender.id,
        reference=tender.reference,
        title=tender.title,
        organization=tender.organization,
        category=tender.category,
        subcategory=tender.subcategory,
        classification_produit=tender.classification_produit,
        publication_date=tender.publication_date,
        deadline=tender.deadline,
        opening_date=tender.opening_date,
        submission_start_date=tender.submission_start_date,
        region=tender.region,
        currency=tender.currency,
        documents_required=tender.documents_required,
        url=tender.url,
        raw_content=tender.raw_content,
        # Process details
        mode_passation=tender.mode_passation,
        source_financement=tender.source_financement,
        nature_prix=tender.nature_prix,
        methodologie_evaluation=tender.methodologie_evaluation,
        # Financial
        total_cautionnement=tender.total_cautionnement,
        total_cautionnement_currency=tender.total_cautionnement_currency or "TND",
        duree_validite=tender.duree_validite,
        prix_cahier_charges=tender.prix_cahier_charges,
        type_cautionnement=tender.type_cautionnement,
        # Structure
        nombre_lots=tender.nombre_lots,
        possibilite_groupement=tender.possibilite_groupement,
        marche_cadre=tender.marche_cadre,
        # Contact
        responsable=tender.responsable,
        adresse_reception=tender.adresse_reception,
        # Status
        status=tender.status,
        indexed=tender.indexed,
        # Lots
        lots=lot_summaries,
        # Timestamps
        created_at=tender.created_at,
        updated_at=tender.updated_at,
    )


@router.delete("/tenders/{tender_id}")
async def delete_tender(tender_id: str, db: Session = Depends(get_db)):
    """Delete a tender, its lots, and all associated vectors from Qdrant."""
    from ..db.models import TenderLot
    
    tender = db.query(Tender).filter(
        (Tender.id == tender_id) | (Tender.reference == tender_id)
    ).first()
    
    if not tender:
        raise HTTPException(status_code=404, detail="Tender not found")
    
    # Delete tender vectors from Qdrant
    TunepsQdrantService.delete_tender_vectors(tender.reference)
    
    # Delete lot vectors from Qdrant (lots were indexed with reference like "tender_ref_lot_1")
    lots = db.query(TenderLot).filter(TenderLot.tender_reference == tender.reference).all()
    for lot in lots:
        lot_reference = f"{tender.reference}_lot_{lot.lot_number}"
        TunepsQdrantService.delete_tender_vectors(lot_reference)
    
    # Delete lots from PostgreSQL
    db.query(TenderLot).filter(TenderLot.tender_reference == tender.reference).delete()
    
    # Delete tender from PostgreSQL
    db.delete(tender)
    db.commit()
    
    return {
        "status": "deleted", 
        "reference": tender.reference,
        "lots_deleted": len(lots)
    }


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
    vector_count = qdrant_stats.get("points_count", 0)
    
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
