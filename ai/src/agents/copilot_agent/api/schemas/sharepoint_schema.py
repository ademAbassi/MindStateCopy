from pydantic import BaseModel
from typing import Dict, Any, List


class CopilotRequest(BaseModel):
    query: str
    credentials: Dict[str, Any]


class Message(BaseModel):
    role: str
    content: str


class CopilotResponse(BaseModel):
    answer: str
    messages: List[Message]
