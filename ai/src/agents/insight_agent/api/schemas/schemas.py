# ai/src/agents/insight_agent/api/schemas/schemas.py

from pydantic import BaseModel, ConfigDict

class InitializeResponse(BaseModel):
    session_id: str
    model_config = ConfigDict(from_attributes=True)


class TalkRequest(BaseModel):
    session_id: str
    question: str


class MsgSchema(BaseModel):
    question: str
    answer: str
    report_pdf: str | None = None
    model_config = ConfigDict(from_attributes=True)


class TalkResponse(BaseModel):
    answer: str
    model_config = ConfigDict(from_attributes=True)
