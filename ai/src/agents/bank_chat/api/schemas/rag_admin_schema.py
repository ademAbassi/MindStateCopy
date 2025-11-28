# ai\src\agents\bank_chat\api\schemas\rag_admin_schema.py
from pydantic import BaseModel

class DocInfo(BaseModel):
    filename: str
    size_kb: float


class DeleteResponse(BaseModel):
    status: str
    deleted_vectors: int