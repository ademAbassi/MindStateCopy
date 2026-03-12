# ai/src/agents/scrapper/services/normalization_service.py
import json

import threading
from datetime import datetime, timezone, date
from typing import Dict
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from ..db.models import RawTender, NormalizedTender
from ..services.llm_service import call_llm_json
from ..prompts import TENDER_NORMALIZATION_PROMPT
from ..utils.logger import log

_normalization_lock = threading.Lock()


def normalize_tender(raw_tender: RawTender) -> Dict:
    """
    Send a single raw tender through LLM normalization.
    Returns the parsed normalized data dict.
    """
    prompt = TENDER_NORMALIZATION_PROMPT.format(
        raw_json=json.dumps(raw_tender.raw_json or {}, ensure_ascii=False, indent=2),
        detail_json=json.dumps(raw_tender.detail_json or {}, ensure_ascii=False, indent=2),
    )

    normalized_data = call_llm_json(prompt)
    return normalized_data


def persist_normalized(db: Session, raw_tender: RawTender, data: Dict) -> NormalizedTender:
    """
    Create a NormalizedTender record from LLM output and link it to the raw tender.
    """
    normalized = NormalizedTender(
        raw_tender_id=raw_tender.id,
        tender_number=raw_tender.tender_number,

        # Listing fields
        buyer=data.get("buyer"),
        publication_date=_parse_date(data.get("publication_date")),
        subject=data.get("subject"),
        submission_deadline=_parse_datetime(data.get("submission_deadline")),

        # LLM-extracted fields
        category=data.get("category"),
        sector=data.get("sector"),
        region=data.get("region"),
        estimated_budget=data.get("estimated_budget"),
        keywords=data.get("keywords"),
        summary_fr=data.get("summary_fr"),
        summary_ar=data.get("summary_ar"),
        language=data.get("language"),
        detail_fields=data.get("detail_fields"),

        # Meta
        normalized_at=datetime.now(timezone.utc),
        llm_model="gpt-4o",
    )

    db.add(normalized)
    raw_tender.is_normalized = True

    return normalized


def normalize_and_persist_all(db: Session) -> Dict:
    """
    Full normalization pipeline:
    1. Query all un-normalized raw_tenders
    2. For each: send to LLM → parse → persist NormalizedTender
    3. Mark raw_tender as normalized
    Returns summary stats.
    """
    acquired = _normalization_lock.acquire(blocking=False)
    if not acquired:
        log.warning("[NORMALIZATION_SERVICE] Normalization already in progress — skipping")
        return {"total_pending": 0, "normalized": 0, "failed": 0, "skipped": 0, "locked": True}

    try:
        log.info(f"[NORMALIZATION_SERVICE] Starting normalization pipeline...")

        pending = db.query(RawTender).filter(RawTender.is_normalized == False).all()
        log.info(f"[NORMALIZATION_SERVICE] Found {len(pending)} tenders pending normalization")

        if not pending:
            return {"total_pending": 0, "normalized": 0, "failed": 0, "skipped": 0}

        normalized_count = 0
        failed_count = 0
        skipped_count = 0

        for raw_tender in pending:
            try:
                log.info(f"[NORMALIZATION_SERVICE] Normalizing tender: {raw_tender.tender_number}")
                data = normalize_tender(raw_tender)
                persist_normalized(db, raw_tender, data)
                db.commit()
                normalized_count += 1

            except IntegrityError:
                db.rollback()
                log.warning(f"[NORMALIZATION_SERVICE] Tender {raw_tender.tender_number} already normalized — skipping")
                skipped_count += 1
            except Exception as e:
                db.rollback()
                log.error(f"[NORMALIZATION_SERVICE] Failed to normalize tender {raw_tender.tender_number}: {e}")
                failed_count += 1
                continue

        log.info(f"[NORMALIZATION_SERVICE] Normalization complete. Normalized: {normalized_count}, Failed: {failed_count}, Skipped: {skipped_count}")

        return {
            "total_pending": len(pending),
            "normalized": normalized_count,
            "failed": failed_count,
            "skipped": skipped_count,
        }
    finally:
        _normalization_lock.release()


# ─── Date Parsing Helpers ────────────────────────────────────────
def _parse_date(date_str: str) -> date | None:
    """Parse a date string (YYYY-MM-DD) into a date object."""
    if not date_str:
        return None
    try:
        return datetime.strptime(date_str, "%Y-%m-%d").date()
    except (ValueError, TypeError):
        log.warning(f"[NORMALIZATION_SERVICE] Could not parse date: {date_str}")
        return None


def _parse_datetime(dt_str: str) -> datetime | None:
    """Parse a datetime string (ISO format) into a datetime object."""
    if not dt_str:
        return None
    try:
        # Handle various ISO formats
        for fmt in ["%Y-%m-%dT%H:%M:%S", "%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M"]:
            try:
                return datetime.strptime(dt_str, fmt).replace(tzinfo=timezone.utc)
            except ValueError:
                continue
        log.warning(f"[NORMALIZATION_SERVICE] Could not parse datetime: {dt_str}")
        return None
    except TypeError:
        return None
