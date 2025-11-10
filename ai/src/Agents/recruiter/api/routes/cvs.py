# ai/src/agents/recruiter/api/routes/cvs.py
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ai.src.agents.recruiter.db import get_db
from ai.src.agents.recruiter.api.schemas.cv import CVSummary, CVDetail, CVListResponse
from ai.src.agents.recruiter.services.doument_service import document_service
from ai.src.agents.recruiter.utils.logger import log

router = APIRouter(prefix="/api/cvs", tags=["CVs"])


# ========== Phase 1: Listing Endpoints ==========

@router.get("", response_model=CVListResponse)
def list_cvs(db: Session = Depends(get_db)):
    """ List all CVs with basic information """
    try:
        cvs = document_service.get_all_cvs(db)

        # Convert to summary format with filename extraction
        cv_summaries = [CVSummary.from_orm_with_filename(cv) for cv in cvs]
        
        log.info(f"Retrieved {len(cvs)} CVs")
        
        return CVListResponse(
            cvs=cv_summaries,
            total=len(cvs)
        )
    except Exception as e:
        log.error(f"Error listing CVs: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve CVs: {str(e)}"
        )


@router.get("/{cv_id}", response_model=CVDetail)
async def get_cv_by_id(cv_id: int, db: Session = Depends(get_db)):
    """ Get complete CV details by ID """
    try:
        cv = document_service.get_cv(cv_id, db)
        
        if not cv:
            log.warning(f"CV with id={cv_id} not found")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"CV with id {cv_id} not found"
            )
        
        log.info(f"Retrieved CV id={cv_id}")
        return CVDetail.model_validate(cv)
        
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"Error retrieving CV {cv_id}: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve CV: {str(e)}"
        )


# ========== Phase 2: Selection-Based Matching ==========
# TODO: Implement POST /cvs/{cv_id}/find-opportunities


# ========== Phase 3: Upload + Match ==========
# TODO: Implement POST /cvs/upload-and-match


# ========== Phase 4: CRUD Operations ==========
# TODO: Implement POST /cvs (upload without matching)
# TODO: Implement DELETE /cvs/{cv_id}
