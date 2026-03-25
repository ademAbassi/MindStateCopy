# ai/src/agents/scrapper/api/routes/tenders.py
import asyncio
from typing import Optional, Dict, Any

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from ai.src.data.db import get_db

from ...db.models import RawTender, NormalizedTender
from ...services.scraper_service import scrape_and_persist
from ...services.normalization_service import normalize_and_persist_all
from ...scheduler import get_scheduler_status, toggle_scheduler
from ...utils.logger import log
from ..schemas.tender import (TenderSummary, TenderDetail, TenderListResponse, ScrapeResponse, NormalizeResponse,
                              StatsResponse, SchedulerStatusResponse, SchedulerToggleResponse, PipelineStepEvent)


router = APIRouter(prefix="/api/scrapper", tags=["Tenders"])


# ─── Scrape & Normalize Actions ──────────────────────────────────

@router.post("/trigger", response_model=ScrapeResponse)
def trigger_scrape(db: Session = Depends(get_db)):
    """Manually trigger a scrape of the TUNEPS portal."""
    log.info(f"[TENDERS] Manual scrape triggered via API")
    try:
        result = scrape_and_persist(db)
        return ScrapeResponse(
            status="success",
            total_scraped=result["total_scraped"],
            new=result["new"],
            skipped=result["skipped"],
        )
    except Exception as e:
        log.error(f"[TENDERS] Scrape failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/normalize", response_model=NormalizeResponse)
def trigger_normalization(db: Session = Depends(get_db)):
    """Trigger LLM normalization on all un-normalized raw tenders."""
    log.info(f"[TENDERS] Normalization triggered via API")
    try:
        result = normalize_and_persist_all(db)
        return NormalizeResponse(
            status="success",
            total_pending=result["total_pending"],
            normalized=result["normalized"],
            failed=result["failed"],
            skipped=result.get("skipped", 0),
        )
    except Exception as e:
        log.error(f"[TENDERS] Normalization failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/run-pipeline")
def run_pipeline(db: Session = Depends(get_db)):
    """Run full pipeline (scrape + normalize) and stream progress via SSE."""
    log.info(f"[TENDERS] Pipeline streaming triggered via API")
    return StreamingResponse(_pipeline_stream(db), media_type="text/event-stream")


async def _pipeline_stream(db: Session):
    """Generator for SSE pipeline events."""
    def _emit(step: int, label: str, status: str, data: Optional[Dict[str, Any]] = None) -> str:
        event = PipelineStepEvent(step=step, label=label, status=status, data=data)
        return f"data: {event.model_dump_json()}\n\n"

    total_stats: Dict[str, Any] = {"scrape": None, "normalize": None}

    # Step 1: Scrape
    yield _emit(1, "Scraping TUNEPS portal", "running")
    await asyncio.sleep(0.1)  # small yield to ensure flush

    try:
        scrape_result = await asyncio.to_thread(scrape_and_persist, db)
        total_stats["scrape"] = scrape_result
        yield _emit(1, "Scraping TUNEPS portal", "done", scrape_result)
    except Exception as e:
        log.error(f"[TENDERS_SSE] Scrape failed: {e}")
        yield _emit(1, "Scraping TUNEPS portal", "error", {"error": str(e)})
        yield _emit(3, "Pipeline complete with errors", "error")
        return

    # Step 2: Normalize
    yield _emit(2, "Normalizing tenders", "running")
    await asyncio.sleep(0.1)

    try:
        norm_result = await asyncio.to_thread(normalize_and_persist_all, db)
        total_stats["normalize"] = norm_result

        status = "error" if norm_result.get("locked") else "done"
        yield _emit(2, "Normalizing tenders", status, norm_result)
    except Exception as e:
        log.error(f"[TENDERS_SSE] Normalization failed: {e}")
        yield _emit(2, "Normalizing tenders", "error", {"error": str(e)})
        yield _emit(3, "Pipeline complete with errors", "error")
        return

    # Step 3: Complete
    yield _emit(3, "Pipeline complete", "done", total_stats)

# ─── Tender CRUD ─────────────────────────────────────────────────

@router.get("/tenders", response_model=TenderListResponse)
def list_tenders(
    category: Optional[str] = None,
    sector: Optional[str] = None,
    region: Optional[str] = None,
    language: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """List normalized tenders with optional filters and pagination."""
    query = db.query(NormalizedTender)

    # Apply filters
    if category:
        query = query.filter(NormalizedTender.category == category)
    if sector:
        query = query.filter(NormalizedTender.sector == sector)
    if region:
        query = query.filter(NormalizedTender.region == region)
    if language:
        query = query.filter(NormalizedTender.language == language)

    total = query.count()
    tenders = (
        query
        .order_by(NormalizedTender.publication_date.desc())
        .all()
    )

    return TenderListResponse(
        tenders=[TenderSummary.model_validate(t) for t in tenders],
        total=total,
    )


# ─── Stats (must be before /{tender_id} to avoid route conflict) ─────────

@router.get("/tenders/stats", response_model=StatsResponse)
def get_stats(db: Session = Depends(get_db)):
    """Get aggregate stats for tenders."""
    total_raw = db.query(RawTender).count()
    total_normalized = db.query(NormalizedTender).count()
    pending = db.query(RawTender).filter(RawTender.is_normalized == False).count()

    # Group by counts
    by_category = dict(
        db.query(NormalizedTender.category, func.count())
        .filter(NormalizedTender.category.isnot(None))
        .group_by(NormalizedTender.category)
        .all()
    )
    by_sector = dict(
        db.query(NormalizedTender.sector, func.count())
        .filter(NormalizedTender.sector.isnot(None))
        .group_by(NormalizedTender.sector)
        .all()
    )
    by_region = dict(
        db.query(NormalizedTender.region, func.count())
        .filter(NormalizedTender.region.isnot(None))
        .group_by(NormalizedTender.region)
        .all()
    )

    return StatsResponse(
        total_raw=total_raw,
        total_normalized=total_normalized,
        pending_normalization=pending,
        by_category=by_category,
        by_sector=by_sector,
        by_region=by_region,
    )


# ─── Tender Detail ────────────────────────────────────────────────

@router.get("/tenders/{tender_id}", response_model=TenderDetail)
def get_tender(tender_id: int, db: Session = Depends(get_db)):
    """Get a single tender with both raw and normalized data."""
    normalized = db.query(NormalizedTender).filter(NormalizedTender.id == tender_id).first()
    if not normalized:
        raise HTTPException(status_code=404, detail="Tender not found")

    raw = db.query(RawTender).filter(RawTender.id == normalized.raw_tender_id).first()

    return TenderDetail(
        id=normalized.id,
        tender_number=normalized.tender_number,
        buyer=normalized.buyer,
        publication_date=normalized.publication_date,
        subject=normalized.subject,
        submission_deadline=normalized.submission_deadline,
        category=normalized.category,
        sector=normalized.sector,
        region=normalized.region,
        estimated_budget=normalized.estimated_budget,
        keywords=normalized.keywords,
        summary_fr=normalized.summary_fr,
        summary_ar=normalized.summary_ar,
        language=normalized.language,
        detail_fields=normalized.detail_fields,
        normalized_at=normalized.normalized_at,
        llm_model=normalized.llm_model,
        raw_json=raw.raw_json if raw else None,
        detail_json=raw.detail_json if raw else None,
        scraped_at=raw.scraped_at if raw else None,
    )


# ─── Scheduler ───────────────────────────────────────────────────

@router.get("/scheduler/status", response_model=SchedulerStatusResponse)
def scheduler_status():
    """Check scheduler state (enabled, interval, next run)."""
    status = get_scheduler_status()
    return SchedulerStatusResponse(**status)


@router.post("/scheduler/toggle", response_model=SchedulerToggleResponse)
def scheduler_toggle():
    """Toggle the scheduled scraping (enable <-> disable)."""
    current_status = get_scheduler_status()["enabled"]
    new_status = not current_status
    toggle_scheduler(new_status)
    return SchedulerToggleResponse(
        status="success",
        enabled=new_status,
    )
