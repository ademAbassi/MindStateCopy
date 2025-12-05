import logging
from fastapi import FastAPI

from ai.src.agents.insight_agent.api.routes.insight_agent_routes import router

# -------------------------------------------------------------------
# ✅ Configuration globale du logging
# -------------------------------------------------------------------
logging.basicConfig(
    level=logging.INFO,  # affiche INFO, WARNING, ERROR, ...
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)

logger = logging.getLogger(__name__)
logger.info("🚀 Insight Agent API démarrée avec logging niveau INFO")

# -------------------------------------------------------------------
# ✅ Application FastAPI
# -------------------------------------------------------------------
app = FastAPI(
    title="Insight Agent API",
    version="1.0.0",
)

@app.get("/")
def root():
    return {
        "message": "Insight Agent API is running 🚀",
        "endpoints": {
            "initialize": "/api/insight-agent/initialize",
            "talk": "/api/insight-agent/talk/{session_id}",
            "docs": "/docs",
        },
    }

app.include_router(router)
