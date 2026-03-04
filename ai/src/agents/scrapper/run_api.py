# ai/src/agents/scrapper/run_api.py
import uvicorn

from contextlib import asynccontextmanager

from api import app
from scheduler import start_scheduler, stop_scheduler
from utils.logger import log


@asynccontextmanager
async def lifespan(app):
    """Start scheduler on app startup, stop on shutdown."""
    start_scheduler()
    yield
    stop_scheduler()


def create_app():
    """Create the FastAPI app with lifespan."""
    app.router.lifespan_context = lifespan
    return app


""" Usage: python -m ai.src.agents.scrapper.run_api """
if __name__ == "__main__":
    log.info(f"[RUN_API] 🚀 Starting TUNEPS Scrapper API server...")
    app = create_app()
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=998,
        log_level="info",
    )
