from pydantic import BaseModel


# # ========= Upload Response =========
# class DocumentUploadResponse(BaseModel):
#     document_id: str
#     markdown: str


# ========= Start Session =========
class StartSessionRequest(BaseModel):
    document_markdown: str

class StartSessionResponse(BaseModel):
    session_id: str


# ========= Ask =========
class AskRequest(BaseModel):
    query: str

class AskResponse(BaseModel):
    result: str

class Message(BaseModel):
    role: str
    content: str

class HistoryResponse(BaseModel):
    session_id: str
    messages: list[Message]
