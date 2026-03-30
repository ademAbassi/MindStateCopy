from fastapi import APIRouter, Depends, HTTPException, status, File, UploadFile, Query, Body, Request
from sqlalchemy.orm import Session
from typing import List
import os
import tempfile
from fastapi.responses import FileResponse

from ...api.schemas.match import CVMatchResponse
from ...api.schemas.cv import CVSummary, CVDetail, CVListResponse
from ...services.doument_service import document_service
from ...services.matching import MatchingService
from ...utils.logger import log
from ...utils.auth import get_current_user_id

from ai.src.data.db import get_db


router = APIRouter(prefix="/api/cvs", tags=["CVs"])


# ========== Phase 1: Listing Endpoints ==========

@router.get("", response_model=CVListResponse, tags=["Recruiter Agent"])
def list_cvs(request: Request, db: Session = Depends(get_db)):
    """ List all CVs with basic information """
    user_id = get_current_user_id(request)
    try:
        cvs = document_service.get_all_cvs(db, user_id=user_id)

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


@router.get("/{cv_id}", response_model=CVDetail, tags=["CVs"])
def get_cv_by_id(cv_id: int, request: Request, db: Session = Depends(get_db)):
    """ Get complete CV details by ID """
    user_id = get_current_user_id(request)
    try:
        cv = document_service.get_cv(cv_id, db, user_id=user_id)
        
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


# ========== NOUVELLE ROUTE : Téléchargement de CV ==========
@router.get("/{cv_id}/download", tags=["CVs"])
def download_cv(cv_id: int, request: Request, db: Session = Depends(get_db)):
    """ Download CV file by ID """
    user_id = get_current_user_id(request)
    try:
        cv = document_service.get_cv(cv_id, db, user_id=user_id)
        
        if not cv:
            log.warning(f"CV with id={cv_id} not found")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"CV with id {cv_id} not found"
            )
        
        if not cv.file_path:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="CV file not found in storage"
            )
        
        # Télécharger le fichier depuis MinIO
        from ai.src.clients.object.minio_storage import download_file
        
        # Créer un fichier temporaire
        tmp_file = tempfile.NamedTemporaryFile(delete=False, suffix=".pdf")
        tmp_path = tmp_file.name
        tmp_file.close()
        
        try:
            # Télécharger depuis MinIO
            download_file(cv.file_path, tmp_path)
            
            # Extraire le nom de fichier
            filename = cv.file_path.split("/")[-1] if "/" in cv.file_path else cv.file_path
            
            # Retourner le fichier
            return FileResponse(
                path=tmp_path,
                filename=filename,
                media_type='application/pdf',
                headers={
                    'Content-Disposition': f'attachment; filename="{filename}"'
                }
            )
        except Exception as e:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
            log.error(f"Error downloading file: {str(e)}")
            raise e
            
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"Error downloading CV {cv_id}: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to download CV: {str(e)}"
        )


# ========== Phase 2: Selection-Based Matching ==========
@router.post("/{cv_id}/find-opportunities", response_model=CVMatchResponse, tags=["CVs"])
def find_opportunities_for_cv(cv_id: int, request: Request, db: Session = Depends(get_db)):
    """ Endpoint #5: Find best matching opportunities for a CV """
    user_id = get_current_user_id(request)
    cv = document_service.get_cv(cv_id, db, user_id=user_id)
    if not cv:
        raise HTTPException(status_code=404, detail="CV not found")

    service = MatchingService(db)
    return service.find_matching_opportunities(cv)


# ========== Phase 3: Upload + Match ==========
@router.post("/upload-and-match", response_model=CVMatchResponse, tags=["CVs"])
def upload_cv_and_find_matches(
    request: Request,
    file: UploadFile = File(...),
    top_n: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db)
):
    """ Upload new CV and find best matching opportunities """
    user_id = get_current_user_id(request)
    cv = document_service.create_cv(file, db, user_id=user_id, categorize=True)
    if not cv.analysis_json:
        raise HTTPException(status_code=500, detail="CV categorization failed")

    service = MatchingService(db)
    return service.find_matching_opportunities(cv, top_n=top_n)


@router.post("/upload-multiple", response_model=dict, tags=["CVs"])
def upload_multiple_cvs(
    request: Request,
    files: List[UploadFile] = File(...),
    categorize: bool = True,
    db: Session = Depends(get_db),
):
    """
    Upload and process multiple PDF CVs at once.
    Each CV is stored, parsed, categorized, and saved in the DB.
    """
    user_id = get_current_user_id(request)
    if not files or len(files) == 0:
        raise HTTPException(status_code=400, detail="No files were uploaded.")

    processed = []
    errors = []

    for file in files:
        try:
            cv = document_service.create_cv(file, db, user_id=user_id, categorize=categorize)
            processed.append({
                "id": cv.id,
                "file_path": cv.file_path,
                "category": cv.category_global,
                "analysis": cv.analysis_json
            })

        except Exception as e:
            errors.append({
                "filename": file.filename,
                "error": str(e)
            })

    return {
        "processed": processed,
        "errors": errors,
        "success_count": len(processed),
        "failed_count": len(errors),
    }


# ========== Phase 4: CRUD Operations ==========

@router.post("", status_code=status.HTTP_201_CREATED, tags=["CVs"])
def upload_cv(
    request: Request,
    file: UploadFile = File(..., description="CV file (PDF, DOCX, TXT)"),
    categorize: bool = Query(True, description="Whether to run AI categorization"),
    db: Session = Depends(get_db)
):
    """
    Upload CV without running matching process.
    Useful for batch uploads or when matching will be done later.
    """
    user_id = get_current_user_id(request)
    try:
        cv = document_service.create_cv(file, db, user_id=user_id, categorize=categorize)
        
        log.info(f"CV uploaded successfully: id={cv.id}")
        
        return {
            "id": cv.id,
            "resource_id": cv.resource_id,
            "file_path": cv.file_path,
            "category_specific": cv.category_specific,
            "category_global": cv.category_global,
            "seniorite": cv.seniorite,
            "message": "CV uploaded successfully"
        }
        
    except Exception as e:
        log.error(f"Error uploading CV: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to upload CV: {str(e)}"
        )


@router.delete("/bulk", status_code=status.HTTP_200_OK, tags=["CVs"])
def bulk_delete_cvs(
    request: Request,
    cv_ids: List[int] = Body(..., embed=True),
    db: Session = Depends(get_db)
):
    """
    Bulk delete CVs and their associated file from storage.
    Also removes all associated match records.
    Returns a summary: deleted / not_found / failed.
    """
    user_id = get_current_user_id(request)
    deleted: List[int] = []
    not_found: List[int] = []
    failed: List[dict] = []

    # remove duplicates while keeping order
    cv_ids = list(dict.fromkeys(cv_ids))

    for cv_id in cv_ids:
        try:
            cv = document_service.get_cv(cv_id, db, user_id=user_id)

            if not cv:
                not_found.append(cv_id)
                continue

            success = document_service.delete_cv(cv_id, db, user_id=user_id)

            if success:
                deleted.append(cv_id)
            else:
                failed.append({"id": cv_id, "error": "Failed to delete CV"})

        except HTTPException as e:
            failed.append({"id": cv_id, "error": e.detail})
        except Exception as e:
            log.error(f"Error deleting CV {cv_id}: {str(e)}")
            failed.append({"id": cv_id, "error": str(e)})

    return {
        "message": "Bulk delete completed",
        "requested": len(cv_ids),
        "deleted_count": len(deleted),
        "not_found_count": len(not_found),
        "failed_count": len(failed),
        "deleted": deleted,
        "not_found": not_found,
        "failed": failed,
    }


@router.delete("/{cv_id}", status_code=status.HTTP_200_OK, tags=["CVs"])
def delete_cv(cv_id: int, request: Request, db: Session = Depends(get_db)):
    """
    Delete CV and its associated file from storage.
    Also removes all associated match records.
    """
    user_id = get_current_user_id(request)
    try:
        cv = document_service.get_cv(cv_id, db, user_id=user_id)
        
        if not cv:
            log.warning(f"CV with id={cv_id} not found")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"CV with id {cv_id} not found"
            )
        
        success = document_service.delete_cv(cv_id, db, user_id=user_id)
        
        if success:
            log.info(f"CV deleted successfully: id={cv_id}")
            return {
                "message": f"CV {cv_id} deleted successfully",
                "id": cv_id
            }
        else:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to delete CV"
            )
            
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"Error deleting CV {cv_id}: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to delete CV: {str(e)}"
        )





