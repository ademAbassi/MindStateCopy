# ai/src/agents/recruiter/api/routes/job_descriptions.py
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Query, Body
from sqlalchemy.orm import Session

from ai.src.agents.recruiter.api.schemas.match import JDMatchResponse
from ai.src.data.db import get_db
from ai.src.agents.recruiter.api.schemas.job_description import JobDescriptionSummary, JobDescriptionDetail, JobDescriptionListResponse
from ai.src.agents.recruiter.services.doument_service import document_service
from ai.src.agents.recruiter.services.matching import MatchingService
from ai.src.agents.recruiter.utils.logger import log

router = APIRouter(prefix="/api/job-descriptions", tags=["Recruiter Agent"])


# ========== Phase 1: Listing Endpoints ==========

@router.get("", response_model=JobDescriptionListResponse, tags=["Job Descriptions"])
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


@router.get("/{jd_id}", response_model=JobDescriptionDetail, tags=["Job Descriptions"])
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

@router.post("/{jd_id}/find-profiles", response_model=JDMatchResponse, tags=["Job Descriptions"])
def find_profiles_for_job_description(jd_id: int, db: Session = Depends(get_db)):
    """ Endpoint #6: Find best matching profiles for a Job Description """
    jd = document_service.get_jd(jd_id, db)
    if not jd:
        raise HTTPException(status_code=404, detail="Job Description not found")

    service = MatchingService(db)
    return service.find_matching_profiles(jd)


# ========== Phase 3: Upload + Match ==========

@router.post("/upload-and-match", response_model=JDMatchResponse, tags=["Job Descriptions"])
def upload_jd_and_find_matches(
        file: UploadFile = File(..., description="Job Description file (PDF, DOCX, TXT)"),
        top_n: int = Query(10, ge=1, le=50, description="Number of top matches to return"),
        db: Session = Depends(get_db)
):
    """ Upload new Job Description and find matching profiles """
    jd = document_service.create_jd(file, db, normalize=True)
    if not jd.analysis_json:
        raise HTTPException(status_code=500, detail="Job Description normalization failed")

    service = MatchingService(db)
    return service.find_matching_profiles(jd, top_n=top_n)


@router.post("/create-and-match", response_model=JDMatchResponse, tags=["Job Descriptions"])
def create_jd_from_text_and_match(
        raw_text: str = Body(..., description="Job description text content", min_length=50),
        top_n: int = Query(10, ge=1, le=50, description="Number of top matches to return"),
        db: Session = Depends(get_db)
):
    """ Create Job Description from text and find matching profiles """
    jd = document_service.create_jd_from_text(raw_text, db, normalize=True)

    if not jd.analysis_json:
        raise HTTPException(status_code=500, detail="Job Description normalization failed")

    service = MatchingService(db)
    return service.find_matching_profiles(jd, top_n=top_n)


# ========== Phase 4: CRUD Operations ==========

@router.post("", status_code=status.HTTP_201_CREATED, tags=["Job Descriptions"])
def upload_job_description(
    file: UploadFile = File(..., embed=True, description="Job Description file (PDF, DOCX, TXT)"),
    normalize: bool = Query(True, description="Whether to run AI normalization"),
    db: Session = Depends(get_db)
):
    """
    Upload Job Description without running matching process.
    Useful for batch uploads or when matching will be done later.
    """
    try:
        jd = document_service.create_jd(file, db, normalize=normalize)
        
        log.info(f"Job Description uploaded successfully: id={jd.id}")
        
        return {
            "id": jd.id,
            "resource_id": jd.resource_id,
            "file_path": jd.file_path,
            "category_specific": jd.category_specific,
            "category_global": jd.category_global,
            "seniorite_souhaitee": jd.seniorite_souhaitee,
            "stack_principal": jd.stack_principal,
            "message": "Job Description uploaded successfully"
        }
        
    except Exception as e:
        log.error(f"Error uploading Job Description: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to upload Job Description: {str(e)}"
        )


@router.post("/create", status_code=status.HTTP_201_CREATED, tags=["Job Descriptions"])
def create_job_description_from_text(
    raw_text: str = Body(..., embed=True, description="Job description text content", min_length=50),
    normalize: bool = Query(True, description="Whether to run AI normalization"),
    db: Session = Depends(get_db)
):
    """
    Create Job Description from raw text without running matching process.
    Useful for batch creation or when matching will be done later.
    """
    try:
        jd = document_service.create_jd_from_text(raw_text, db, normalize=normalize)
        
        log.info(f"Job Description created from text successfully: id={jd.id}")
        
        return {
            "id": jd.id,
            "resource_id": jd.resource_id,
            "category_specific": jd.category_specific,
            "category_global": jd.category_global,
            "seniorite_souhaitee": jd.seniorite_souhaitee,
            "stack_principal": jd.stack_principal,
            "message": "Job Description created successfully"
        }
        
    except Exception as e:
        log.error(f"Error creating Job Description from text: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create Job Description: {str(e)}"
        )


@router.delete("/{jd_id}", status_code=status.HTTP_200_OK, tags=["Job Descriptions"])
def delete_job_description(jd_id: int, db: Session = Depends(get_db)):
    """
    Delete Job Description and its associated file from storage.
    Also removes all associated match records.
    """
    try:
        jd = document_service.get_jd(jd_id, db)
        
        if not jd:
            log.warning(f"Job Description with id={jd_id} not found")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Job Description with id {jd_id} not found"
            )
        
        success = document_service.delete_jd(jd_id, db)
        
        if success:
            log.info(f"Job Description deleted successfully: id={jd_id}")
            return {
                "message": f"Job Description {jd_id} deleted successfully",
                "id": jd_id
            }
        else:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to delete Job Description"
            )
            
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"Error deleting Job Description {jd_id}: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to delete Job Description: {str(e)}"
        )

