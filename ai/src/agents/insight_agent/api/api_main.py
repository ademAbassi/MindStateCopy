from fastapi import FastAPI
from ai.src.agents.insight_agent.api.routes.insight_agent_routes import router

app = FastAPI(
    title="Insight Agent API",
    version="1.0.0"
)

app.include_router(router)


