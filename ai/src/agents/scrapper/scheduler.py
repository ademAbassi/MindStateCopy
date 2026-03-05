# ai/src/agents/scrapper/scheduler.py
import os
from apscheduler.schedulers.background import BackgroundScheduler

from .services.scraper_service import scrape_and_persist
from .services.normalization_service import normalize_and_persist_all
from .utils.logger import log

from ai.src.data.db import SessionLocal


# Interval config — SCRAPE_INTERVAL_MINUTES takes priority (for testing).
# Falls back to SCRAPE_INTERVAL_HOURS (production default: 6h).
_INTERVAL_MINUTES = os.getenv("SCRAPE_INTERVAL_MINUTES")
_INTERVAL_HOURS   = float(os.getenv("SCRAPE_INTERVAL_HOURS"))

if _INTERVAL_MINUTES:
    _job_kwargs    = {"minutes": float(_INTERVAL_MINUTES)}
    _interval_label = f"every {_INTERVAL_MINUTES}min"
else:
    _job_kwargs    = {"hours": _INTERVAL_HOURS}
    _interval_label = f"every {_INTERVAL_HOURS}h"

scheduler = BackgroundScheduler()
_enabled = True


def _run_pipeline():
    """Execute the full scrape + normalize pipeline."""
    log.info(f"[SCHEDULER] Scheduled scrape pipeline starting...")
    db = SessionLocal()
    try:
        # Step 1: Scrape
        scrape_result = scrape_and_persist(db)
        log.info(f"[SCHEDULER] Scrape result: {scrape_result}")

        # Step 2: Normalize
        normalize_result = normalize_and_persist_all(db)
        log.info(f"[SCHEDULER] Normalize result: {normalize_result}")

    except Exception as e:
        log.error(f"[SCHEDULER] Scheduled pipeline failed: {e}")
    finally:
        db.close()


def start_scheduler():
    """Start the scheduler with the configured interval."""
    global _enabled
    if not _enabled:
        log.info(f"[SCHEDULER] Scheduler is disabled, skipping start")
        return

    scheduler.add_job(
        _run_pipeline,
        "interval",
        **_job_kwargs,
        id="tuneps_scrape",
        replace_existing=True,
    )
    scheduler.start()
    log.info(f"[SCHEDULER] Scheduler started — interval: {_interval_label}")


def stop_scheduler():
    """Stop the scheduler."""
    if scheduler.running:
        scheduler.shutdown(wait=False)
        log.info(f"[SCHEDULER] Scheduler stopped")


def toggle_scheduler(enable: bool):
    """Enable or disable the scheduler."""
    global _enabled
    _enabled = enable
    if enable:
        if not scheduler.running:
            start_scheduler()
        log.info(f"[SCHEDULER] Scheduler enabled")
    else:
        stop_scheduler()
        log.info(f"[SCHEDULER] Scheduler disabled")


def get_scheduler_status() -> dict:
    """Return current scheduler state."""
    next_run = None
    if scheduler.running:
        job = scheduler.get_job("tuneps_scrape")
        if job and job.next_run_time:
            next_run = job.next_run_time.isoformat()

    return {
        "enabled": _enabled,
        "interval": _interval_label,
        "next_run": next_run,
    }
