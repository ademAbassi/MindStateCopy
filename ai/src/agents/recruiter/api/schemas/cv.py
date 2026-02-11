# ai/src/agents/recruiter/api/schemas/cv.py
from datetime import datetime
from typing import Optional, List, Any
from pydantic import BaseModel, Field


class CVSummary(BaseModel):
    """Summary view of a CV for listing endpoints."""
    id: int
    resource_id: str
    filename: Optional[str] = Field(None, description="Extracted filename from file_path")
    category_specific: Optional[str] = None
    category_global: Optional[str] = None
    seniorite: Optional[str] = None
    annee_experience: Optional[int] = None
    created_at: datetime

    class Config:
        from_attributes = True

    @classmethod
    def from_orm_with_filename(cls, cv):
        """Create CVSummary with extracted filename from file_path."""
        filename = None
        if cv.file_path:
            # Extract filename from path (handle both Unix and Windows paths)
            filename = cv.file_path.replace("\\", "/").split("/")[-1]
        
        return cls(
            id=cv.id,
            resource_id=cv.resource_id,
            filename=filename,
            category_specific=cv.category_specific,
            category_global=cv.category_global,
            seniorite=cv.seniorite,
            annee_experience=cv.annee_experience,
            created_at=cv.created_at
        )


class CVDetail(BaseModel):
    """Complete CV details."""
    id: int
    resource_id: str
    file_path: Optional[str] = None
    raw_text: str
    email: Optional[str] = None
    name: Optional[str] = None
    phone: Optional[str] = None
    category_specific: Optional[str] = None
    category_global: Optional[str] = None
    stack_principal: Optional[str] = None
    competences_principales: Optional[List[Any]] = None
    competences_peripheriques: Optional[List[Any]] = None
    experiences_precedentes: Optional[List[Any]] = None
    seniorite: Optional[str] = None
    annee_experience: Optional[int] = None
    secteur_experience: Optional[List[Any]] = None
    langues: Optional[List[Any]] = None
    diplomes_formations_certificats: Optional[List[Any]] = None
    fraicheur_competences: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class CVListResponse(BaseModel):
    """Response for listing CVs."""
    cvs: List[CVSummary]
    total: int
