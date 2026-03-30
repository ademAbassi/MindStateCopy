# ai/src/agents/recruiter/api/routes/job_descriptions.py
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Query, Body, BackgroundTasks, Request
from sqlalchemy.orm import Session
from typing import List
from ...api.schemas.job_description import JobDescriptionSummary, JobDescriptionDetail, JobDescriptionListResponse
from ...api.schemas.match import JDMatchResponse
from ...services.doument_service import document_service
from ...services.matching import MatchingService
from ...utils.logger import log
from ...utils.auth import get_current_user_id
import os
import tempfile
from fastapi.responses import FileResponse

from ai.src.data.db import get_db

router = APIRouter(prefix="/api/job-descriptions", tags=["Recruiter Agent"])


# ========== Phase 1: Listing Endpoints ==========

@router.get("", response_model=JobDescriptionListResponse, tags=["Job Descriptions"])
def list_job_descriptions(request: Request, db: Session = Depends(get_db)):
    """ List all Job Descriptions with basic information """
    user_id = get_current_user_id(request)
    try:
        jds = document_service.get_all_jds(db, user_id=user_id)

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
def get_job_description_by_id(jd_id: int, request: Request, db: Session = Depends(get_db)):
    """ Get complete Job Description details by ID """
    user_id = get_current_user_id(request)
    try:
        jd = document_service.get_jd(jd_id, db, user_id=user_id)
        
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
def find_profiles_for_job_description(jd_id: int, request: Request, db: Session = Depends(get_db)):
    """ Endpoint #6: Find best matching profiles for a Job Description """
    user_id = get_current_user_id(request)
    jd = document_service.get_jd(jd_id, db, user_id=user_id)
    if not jd:
        raise HTTPException(status_code=404, detail="Job Description not found")

    service = MatchingService(db)
    return service.find_matching_profiles(jd)


# ========== Phase 3: Upload + Match ==========

@router.post("/upload-and-match", response_model=JDMatchResponse)
def upload_jd_and_find_matches(
        request: Request,
        file: UploadFile = File(..., description="Job Description file (PDF, DOCX, TXT)"),
        top_n: int = Query(10, ge=1, le=50, description="Number of top matches to return"),
        db: Session = Depends(get_db)
):
    """ Upload new Job Description and find matching profiles """
    user_id = get_current_user_id(request)
    jd = document_service.create_jd(file, db, user_id=user_id, normalize=True)
    if not jd.analysis_json:
        raise HTTPException(status_code=500, detail="Job Description normalization failed")

    service = MatchingService(db)
    return service.find_matching_profiles(jd, top_n=top_n)


@router.post("/create-and-match", response_model=JDMatchResponse, tags=["Job Descriptions"])
def create_jd_from_text_and_match(
        request: Request,
        raw_text: str = Body(..., embed=True, description="Job description text content", min_length=50),
        top_n: int = Query(10, ge=1, le=50, description="Number of top matches to return"),
        db: Session = Depends(get_db)
):
    """ Create Job Description from text and find matching profiles """
    user_id = get_current_user_id(request)
    jd = document_service.create_jd_from_text(raw_text, db, user_id=user_id, normalize=True)

    if not jd.analysis_json:
        raise HTTPException(status_code=500, detail="Job Description normalization failed")

    service = MatchingService(db)
    return service.find_matching_profiles(jd, top_n=top_n)


# ========== Phase 4: CRUD Operations ==========

@router.post("", status_code=status.HTTP_201_CREATED, tags=["Job Descriptions"])
def upload_job_description(
    request: Request,
    file: UploadFile = File(..., description="Job Description file (PDF, DOCX, TXT)"),
    normalize: bool = Query(True, description="Whether to run AI normalization"),
    db: Session = Depends(get_db)
):
    """
    Upload Job Description without running matching process.
    Useful for batch uploads or when matching will be done later.
    """
    user_id = get_current_user_id(request)
    try:
        jd = document_service.create_jd(file, db, user_id=user_id, normalize=normalize)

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
    request: Request,
    raw_text: str = Body(..., embed=True, description="Job description text content", min_length=50),
    normalize: bool = Query(True, description="Whether to run AI normalization"),
    db: Session = Depends(get_db)
):
    """
    Create Job Description from raw text without running matching process.
    Useful for batch creation or when matching will be done later.
    """
    user_id = get_current_user_id(request)
    try:
        jd = document_service.create_jd_from_text(raw_text, db, user_id=user_id, normalize=normalize)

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

@router.delete("/bulk", status_code=status.HTTP_200_OK, tags=["Job Descriptions"])
def bulk_delete_job_descriptions(
    request: Request,
    jd_ids: List[int] = Body(..., embed=True),
    db: Session = Depends(get_db)
):
    """
    Bulk delete Job Descriptions and their associated file from storage.
    Also removes all associated match records.
    Returns a summary: deleted / not_found / failed.
    """
    user_id = get_current_user_id(request)
    deleted: List[int] = []
    not_found: List[int] = []
    failed: List[dict] = []

    # remove duplicates while keeping order
    jd_ids = list(dict.fromkeys(jd_ids))

    for jd_id in jd_ids:
        try:
            jd = document_service.get_jd(jd_id, db, user_id=user_id)

            if not jd:
                not_found.append(jd_id)
                continue

            success = document_service.delete_jd(jd_id, db, user_id=user_id)

            if success:
                deleted.append(jd_id)
            else:
                failed.append({"id": jd_id, "error": "Failed to delete Job Description"})

        except HTTPException as e:
            failed.append({"id": jd_id, "error": e.detail})
        except Exception as e:
            log.error(f"Error deleting Job Description {jd_id}: {str(e)}")
            failed.append({"id": jd_id, "error": str(e)})

    return {
        "message": "Bulk delete completed",
        "requested": len(jd_ids),
        "deleted_count": len(deleted),
        "not_found_count": len(not_found),
        "failed_count": len(failed),
        "deleted": deleted,
        "not_found": not_found,
        "failed": failed,
    }

@router.delete("/{jd_id}", status_code=status.HTTP_200_OK, tags=["Job Descriptions"])
def delete_job_description(jd_id: int, request: Request, db: Session = Depends(get_db)):
    """
    Delete Job Description and its associated file from storage.
    Also removes all associated match records.
    """
    user_id = get_current_user_id(request)
    try:
        jd = document_service.get_jd(jd_id, db, user_id=user_id)

        if not jd:
            log.warning(f"Job Description with id={jd_id} not found")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Job Description with id {jd_id} not found"
            )

        success = document_service.delete_jd(jd_id, db, user_id=user_id)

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

@router.get("/{jd_id}/download", tags=["Job Descriptions"])
def download_job_description(
    jd_id: int,
    request: Request,
    filename: str | None = Query(None, description="Optional filename override"),
    db: Session = Depends(get_db),
):
    """Download Job Description file by ID (MinIO -> temp file -> FileResponse)"""
    user_id = get_current_user_id(request)
    try:
        jd = document_service.get_jd(jd_id, db, user_id=user_id)

        if not jd:
            log.warning(f"Job Description with id={jd_id} not found")
            raise HTTPException(status_code=404, detail=f"Job Description with id {jd_id} not found")

        if not jd.file_path:
            raise HTTPException(status_code=404, detail="Job Description file not found in storage")

        from ai.src.clients.object.minio_storage import download_file

        # Nom par défaut = celui stocké côté backend
        stored_filename = jd.file_path.split("/")[-1] if "/" in jd.file_path else jd.file_path

        # Si le front envoie un filename, on l'utilise
        download_name = (filename or stored_filename).strip()

        # Extension: priorité au nom download_name; fallback stored_filename
        ext = (os.path.splitext(download_name)[1] or os.path.splitext(stored_filename)[1] or "").lower()

        media_types = {
            ".pdf": "application/pdf",
            ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ".txt": "text/plain",
        }
        media_type = media_types.get(ext, "application/octet-stream")

        tmp_file = tempfile.NamedTemporaryFile(delete=False, suffix=ext or ".bin")
        tmp_path = tmp_file.name
        tmp_file.close()

        try:
            download_file(jd.file_path, tmp_path)

            return FileResponse(
                path=tmp_path,
                filename=download_name,
                media_type=media_type,
                headers={"Content-Disposition": f'attachment; filename="{download_name}"'},
            )

        except Exception as e:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
            log.error(f"Error downloading JD file: {str(e)}")
            raise

    except HTTPException:
        raise
    except Exception as e:
        log.error(f"Error downloading Job Description {jd_id}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to download Job Description: {str(e)}")



