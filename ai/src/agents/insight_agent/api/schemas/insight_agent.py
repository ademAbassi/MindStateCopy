from pydantic import BaseModel
from typing import Optional


class InsightAgentRequest(BaseModel):
    user_input: str
    num_results: Optional[int] = None


class InsightAgentResponse(BaseModel):
    answer: str
