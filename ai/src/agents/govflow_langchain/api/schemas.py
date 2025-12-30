from datetime import date
from pydantic import BaseModel, root_validator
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

class TaskResponse(BaseModel):
    
    result: str
    task: Optional[str] = None
    raw: Optional[Dict[str, Any]] = None

class GovFlowMessage(BaseModel):
    role: str                 # "user" | "assistant"
    content: str              # texte à afficher
    task: Optional[str] = None
    raw: Optional[Dict[str, Any]] = None   # détails techniques (tax_raw, etc.)
    
    class Config:
        # Exclure les champs None lors de la sérialisation JSON
        json_encoders = {type(None): lambda v: None}
        exclude_none = True

class GovFlowHistoryResponse(BaseModel):
    session_id: str
    messages: List[GovFlowMessage]




# class FiscalAchatResponse(BaseModel):
#     id: int
#     document_id: int
#     minio_url: Optional[str]
#     facture: Optional[str] = None
#     date: Optional[str] = None  # Keep as string in response
#     fournisseur: Optional[str] = None
#     nif_fournisseur: Optional[str] = None
#     ht: Optional[float] = None
#     tva: Optional[float] = None
#     ttc: Optional[float] = None
#     mode: Optional[str] = None
#     year_month: Optional[str] = None

#     class Config:
#         orm_mode = True  

#     @classmethod
#     def from_orm(cls, orm_obj):
#         """Custom method to handle conversion of ORM object to Pydantic model"""
        
#         response = cls(
#             id=orm_obj.id,
#             document_id=orm_obj.document_id,
#             facture=orm_obj.facture,
#             date=orm_obj.date.strftime("%Y-%m-%d") if orm_obj.date else None,  # Convert date if present
#             fournisseur=orm_obj.fournisseur,
#             nif_fournisseur=orm_obj.nif_fournisseur,
#             ht=float(orm_obj.ht) if orm_obj.ht else None,
#             tva=float(orm_obj.tva) if orm_obj.tva else None,
#             ttc=float(orm_obj.ttc) if orm_obj.ttc else None,
#             mode=orm_obj.mode,
#             year_month=orm_obj.year_month
#         )
#         return response

# Use shared models from govflow (not govflow_langchain) to avoid duplicate table definitions
from ai.src.agents.govflow.db.models import FiscalAchat, MinioFileLink
from datetime import date, datetime
class FiscalAchatResponse(BaseModel):
    # id: int
    document_id: int
    minio_url: Optional[str]
    facture: Optional[str]
    date: Optional[date]
    fournisseur: Optional[str]
    iu: Optional[str]
    ht: Optional[float]
    tva: Optional[float]
    ttc: Optional[float]
    mode: Optional[str]
    year_month: Optional[str]
    created_at: datetime
    

    class Config:
        from_attributes = True


# ---------------------- COMPANY IU SCHEMAS ----------------------
class CompanyIUCreate(BaseModel):
    """Schema for creating a new company IU entry"""
    company_name: str
    iu: str

class CompanyIUUpdate(BaseModel):
    """Schema for updating an existing company IU entry"""
    company_name: Optional[str] = None
    iu: Optional[str] = None

class CompanyIUResponse(BaseModel):
    """Schema for company IU response"""
    id: int
    company_name: str
    iu: str
    created_at: datetime

    class Config:
        from_attributes = True


