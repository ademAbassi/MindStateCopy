# ai/src/agents/insight_agent/api/schemas/insight_agent.py
from pydantic import BaseModel

class InsightAgentResponse(BaseModel):
    answer: str
