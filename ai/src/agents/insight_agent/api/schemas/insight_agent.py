from pydantic import BaseModel


class InsightAgentRequest(BaseModel):
    user_input: str  


class InsightAgentResponse(BaseModel):
    answer: str
