from fastapi import FastAPI

from ..config.config import get_settings
from ..config.logging import configure_logging
import structlog

settings = get_settings()
configure_logging(settings.log_level)

# App instance
app = FastAPI(title=settings.app_name, debug=settings.debug)
logger = structlog.get_logger(__name__)


@app.on_event("startup")
def _startup() -> None:
    logger.info("service_started", version=settings.version, environment=settings.environment)


@app.get("/healthz")
def healthz() -> dict:
    return {"status": "ok"}


@app.get("/version")
def version() -> dict:
    return {"version": settings.version}


# Backward-compatible simple health
@app.get("/health")
def health() -> dict:
    return {"ok": True}


try:
    # Optional: include chat routes if available
    from .routes import chat as chat_routes  # type: ignore

    if hasattr(chat_routes, "router"):
        app.include_router(chat_routes.router, prefix="/v1/agents/hrchat", tags=["hrchat"])
except Exception:
    # Safe to ignore if routes are not ready yet
    pass
