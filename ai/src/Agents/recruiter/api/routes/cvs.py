# ai/src/agents/recruiter/api/routes/cvs.py
from fastapi import APIRouter, Depends, HTTPException, status, File, UploadFile, Query
from sqlalchemy.orm import Session

from ai.src.agents.recruiter.api.schemas.match import CVMatchResponse
from ai.src.agents.recruiter.db import get_db
from ai.src.agents.recruiter.api.schemas.cv import CVSummary, CVDetail, CVListResponse
from ai.src.agents.recruiter.services.doument_service import document_service
from ai.src.agents.recruiter.services.matching import MatchingService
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
def get_cv_by_id(cv_id: int, db: Session = Depends(get_db)):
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
@router.post("/{cv_id}/find-opportunities", response_model=CVMatchResponse)
def find_opportunities_for_cv(cv_id: int, db: Session = Depends(get_db)):
    """ Endpoint #5: Find best matching opportunities for a CV """
    cv = document_service.get_cv(cv_id, db)
    if not cv:
        raise HTTPException(status_code=404, detail="CV not found")

    service = MatchingService(db)
    return service.find_matching_opportunities(cv)


# ========== Phase 3: Upload + Match ==========
@router.post("/upload-and-match", response_model=CVMatchResponse)
def upload_cv_and_find_matches(
    file: UploadFile = File(...),
    top_n: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db)
):
    """ Upload new CV and find best matching opportunities """
    cv = document_service.create_cv(file, db, categorize=True)
    if not cv.analysis_json:
        raise HTTPException(status_code=500, detail="CV categorization failed")

    service = MatchingService(db)
    return service.find_matching_opportunities(cv, top_n=top_n)


# ========== Phase 4: CRUD Operations ==========
# TODO: Implement POST /cvs (upload without matching)
# TODO: Implement DELETE /cvs/{cv_id}
