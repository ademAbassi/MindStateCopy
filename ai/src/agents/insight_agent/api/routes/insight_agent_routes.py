from fastapi import APIRouter, HTTPException
from dotenv import load_dotenv
import os

from ai.src.agents.insight_agent.agent import DataCollectionAgent
from ai.src.agents.insight_agent.api.schemas.insight_agent import (
    InsightAgentRequest,
    InsightAgentResponse
)

load_dotenv(dotenv_path="C:/Users/msi/app/ai/.env")

router = APIRouter(
    prefix="/api/insight-agent",
    tags=["Insight Agent"]
)

API_KEY = os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT")
MODEL = "gpt-4.1-mini"
CSV_PATH = "C:/Users/msi/app/ai/src/agents/insight_agent/collected_data.csv"
DEFAULT_RESULTS = 7


# ⚠️ IMPORTANT : on instancie l’agent DANS la route
def get_agent():
    if not API_KEY:
        raise HTTPException(status_code=500, detail="Missing API Key")

    return DataCollectionAgent(
        api_key=API_KEY,
        model_name=MODEL,
        csv_path=CSV_PATH,
        num_results=DEFAULT_RESULTS
    )


@router.post("/run", response_model=InsightAgentResponse)
async def run_agent(payload: InsightAgentRequest):

    agent = get_agent()  # nouvelle instanciation propre

    try:
        if payload.num_results:
            agent.num_results = payload.num_results

        answer = agent.run(payload.user_input)
        return InsightAgentResponse(answer=answer)

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
