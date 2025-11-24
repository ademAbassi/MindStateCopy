from pydantic import BaseModel
from typing import Optional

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
