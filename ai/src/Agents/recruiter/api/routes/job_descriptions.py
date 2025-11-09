# ai/src/agents/recruiter/api/routes/job_descriptions.py
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ai.src.agents.recruiter.db import get_db
from ai.src.agents.recruiter.api.schemas.job_description import JobDescriptionSummary, JobDescriptionDetail, JobDescriptionListResponse
from ai.src.agents.recruiter.services.doument_service import document_service
from ai.src.agents.recruiter.utils.logger import log

router = APIRouter(prefix="/api/job-descriptions", tags=["Job Descriptions"])


# ========== Phase 1: Listing Endpoints ==========

@router.get("", response_model=JobDescriptionListResponse)
def list_job_descriptions(db: Session = Depends(get_db)):
    """ List all Job Descriptions with basic information """
    try:
        jds = document_service.get_all_jds(db)

        # Convert to summary format with filename extraction
        jd_summaries = [JobDescriptionSummary.from_orm_with_filename(jd) for jd in jds]
        
        log.info(f"Retrieved {len(jds)} Job Descriptions")
        
        return JobDescriptionListResponse(
            job_descriptions=jd_summaries,
            total=len(jds)
        )
    except Exception as e:
        log.error(f"Error listing Job Descriptions: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve Job Descriptions: {str(e)}"
        )


@router.get("/{jd_id}", response_model=JobDescriptionDetail)
def get_job_description_by_id(jd_id: int, db: Session = Depends(get_db)):
    """ Get complete Job Description details by ID """
    try:
        jd = document_service.get_jd(jd_id, db)
        
        if not jd:
            log.warning(f"Job Description with id={jd_id} not found")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Job Description with id {jd_id} not found"
            )
        
        log.info(f"Retrieved Job Description id={jd_id}")
        return JobDescriptionDetail.model_validate(jd)
        
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"Error retrieving Job Description {jd_id}: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve Job Description: {str(e)}"
        )


# ========== Phase 2: Selection-Based Matching ==========
# TODO: Implement POST /job-descriptions/{jd_id}/find-profiles


# ========== Phase 3: Upload + Match ==========
# TODO: Implement POST /job-descriptions/create-and-match


# ========== Phase 4: CRUD Operations ==========
# TODO: Implement POST /job-descriptions (upload without matching)
# TODO: Implement DELETE /job-descriptions/{jd_id}
