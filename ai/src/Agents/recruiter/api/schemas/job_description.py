# ai/src/agents/recruiter/api/schemas/job_description.py
from datetime import datetime
from typing import Optional, List, Any
from pydantic import BaseModel, Field


class JobDescriptionSummary(BaseModel):
    """Summary view of a Job Description for listing endpoints."""
    id: int
    resource_id: str
    filename: Optional[str] = Field(None, description="Extracted filename from file_path")
    category_specific: Optional[str] = None
    category_global: Optional[str] = None
    seniorite_souhaitee: Optional[str] = None
    stack_principal: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True

    @classmethod
    def from_orm_with_filename(cls, jd):
        """Create JobDescriptionSummary with extracted filename from file_path."""
        filename = None
        if jd.file_path:
            # Extract filename from path (handle both Unix and Windows paths)
            filename = jd.file_path.replace("\\", "/").split("/")[-1]
        
        return cls(
            id=jd.id,
            resource_id=jd.resource_id,
            filename=filename,
            category_specific=jd.category_specific,
            category_global=jd.category_global,
            seniorite_souhaitee=jd.seniorite_souhaitee,
            stack_principal=jd.stack_principal,
            created_at=jd.created_at
        )


class JobDescriptionDetail(BaseModel):
    """Complete Job Description details."""
    id: int
    resource_id: str
    file_path: str
    raw_text: str
    category_specific: Optional[str] = None
    category_global: Optional[str] = None
    stack_principal: Optional[str] = None
    competences_principales: Optional[List[Any]] = None
    competences_peripheriques: Optional[List[Any]] = None
    seniorite_souhaitee: Optional[str] = None
    secteurs_cibles: Optional[List[Any]] = None
    created_at: datetime

    class Config:
        from_attributes = True


class JobDescriptionListResponse(BaseModel):
    """Response for listing Job Descriptions."""
    job_descriptions: List[JobDescriptionSummary]
    total: int
