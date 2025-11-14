# ai/src/agents/doc_insight/api/schemas/document.py

from pydantic import BaseModel

class DocumentUploadResponse(BaseModel):
    document_id: str
    message: str


class StartSessionResponse(BaseModel):
    session_id: str
    message: str


class AskResponse(BaseModel):
    session_id: str
    result: str
    task: str
