from pydantic import BaseModel
from typing import Optional
from typing import List, Optional, Dict, Any
class DocumentResponse(BaseModel):
    id: int
    file_path: str
    status: str
    class Config:
        from_attributes = True

class DocumentAnalysisResponse(BaseModel):
    id: int
    document_id: int
    type_document: Optional[str]
    author: Optional[str]
    date: Optional[str]
    key_information: Optional[str]
    summary: Optional[str]
    relevant_department: Optional[str]
    
    class Config:
        from_attributes = True



class GovFlowMessage(BaseModel):
    role: str                 # "user" | "assistant"
    content: str              # texte à afficher
    task: Optional[str] = None
    raw: Optional[Dict[str, Any]] = None   # détails techniques (tax_raw, etc.)

class GovFlowHistoryResponse(BaseModel):
    session_id: str
    messages: List[GovFlowMessage]

