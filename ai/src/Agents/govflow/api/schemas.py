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
    auteur: Optional[str]
    date: Optional[str]
    informations_cles: Optional[str]
    resume: Optional[str]
    service_concerne: Optional[str]
    
    class Config:
        from_attributes = True
