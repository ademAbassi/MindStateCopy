# ai/src/agents/recruiter/api/routes/health.py
from fastapi import APIRouter
from sqlalchemy import text
from ai.src.data.db import SessionLocal
from ai.src.agents.recruiter.utils.logger import log

router = APIRouter(prefix="/api", tags=["Recruiter Agent"])


@router.get("/health", tags=["Health"])
def health_check():
    """Health check endpoint - verify API and database connectivity."""
    try:
        db = SessionLocal()
        db.execute(text('SELECT 1'))
        db.close()

        return {
            "status": "healthy",
            "database": "connected"
        }
    except Exception as e:
        log.error(f"Health check failed: {e}")
        return {
            "status": "unhealthy",
            "database": "disconnected",
            "error": str(e)
        }
