# ai/src/agents/recruiter/api/schemas/__init__.py
from ai.src.agents.recruiter.api.schemas.cv import CVSummary, CVDetail, CVListResponse
from ai.src.agents.recruiter.api.schemas.job_description import (
    JobDescriptionSummary,
    JobDescriptionDetail,
    JobDescriptionListResponse
)

__all__ = [
    "CVSummary",
    "CVDetail",
    "CVListResponse",
    "JobDescriptionSummary",
    "JobDescriptionDetail",
    "JobDescriptionListResponse",
]