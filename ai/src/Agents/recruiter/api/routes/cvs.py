# ai/src/agents/recruiter/api/routes/cvs.py
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ai.src.agents.recruiter.api.schemas.match import CVMatchResponse, MatchScore
from ai.src.agents.recruiter.db import get_db
from ai.src.agents.recruiter.api.schemas.cv import CVSummary, CVDetail, CVListResponse
from ai.src.agents.recruiter.db.models import JobDescription
from ai.src.agents.recruiter.services.coarse_filter import CoarseFilter
from ai.src.agents.recruiter.services.doument_service import document_service
from ai.src.agents.recruiter.services.llm_service import LLMService
from ai.src.agents.recruiter.services.scoring import Scoring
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
@router.post("/{cv_id}/find-opportunities", response_model=CVMatchResponse)
def find_opportunities_for_cv(cv_id: int, db: Session = Depends(get_db)):
    """ Endpoint #5: Find best matching opportunities for a CV """
    try:
        # Step 1: Get CV
        cv = document_service.get_cv(cv_id, db)
        if not cv:
            log.warning(f"CV not found: {cv_id}")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"CV with id {cv_id} not found"
            )

        log.info(f"Finding opportunities for CV {cv_id} (category: {cv.category_global})")

        cv_analysis = cv.analysis_json

        # Step 3: Filter JDs by category_global (fast DB query)
        jds = db.query(JobDescription).filter(
            JobDescription.category_global == cv.category_global
        ).all()

        log.info(f"Found {len(jds)} JDs with matching category_global")

        if len(jds) == 0:
            log.warning(f"No opportunities found for category: {cv.category_global}")
            return CVMatchResponse(
                cv_id=cv.id,
                cv_resource_id=cv.resource_id,
                total_opportunities_analyzed=0,
                total_matches_found=0,
                matches=[]
            )

        # Step 4: Apply coarse filter if too many results
        coarse_filter_threshold = 20
        if len(jds) > coarse_filter_threshold:
            log.info(f"Applying coarse filter (>{coarse_filter_threshold} JDs)...")
            llm_service = LLMService()
            coarse_filter = CoarseFilter(llm_service)

            jds_lite = [
                {
                    "id": jd.id,
                    "title": jd.category_specific,
                    "description": jd.raw_text[:500]  # Truncate for efficiency
                }
                for jd in jds
            ]

            filtered_ids = coarse_filter.shortlist_opportunities(cv_analysis, jds_lite)
            jds = [jd for jd in jds if jd.id in filtered_ids]
            log.info(f"After coarse filter: {len(jds)} JDs remain")

        # Step 5: Prepare opportunities for detailed scoring
        opportunities = []
        for jd in jds:
            opp = jd.analysis_json.copy()
            opp["id"] = jd.id
            opportunities.append(opp)

        # Step 6: Run detailed scoring
        log.info(f"Running detailed scoring for {len(opportunities)} opportunities...")
        llm_service = LLMService()
        scoring_service = Scoring(db, llm_service)

        matches = scoring_service.score_cv_against_opportunities(
            cv_analysis=cv_analysis,
            cv_category=cv.category_specific,
            opportunities=opportunities,
            cv_id=cv_id
        )

        # Step 7: Convert to response format and sort by score_global
        match_scores = []
        for match in matches:
            # Get JD info for response
            jd = next((j for j in jds if j.id == match.jd_id), None)
            match_scores.append(MatchScore(
                jd_id=match.jd_id,
                jd_title=jd.category_specific if jd else None,
                category_match_score=match.category_match_score,
                matching_competences_principales=match.matching_competences_principales,
                matching_competences_peripheriques=match.matching_competences_peripheriques,
                matching_competences_global=match.matching_competences_global,
                matching_seniorite=match.matching_seniorite,
                matching_secteur=match.matching_secteur,
                score_global=match.score_global,
                recommendation=match.recommendation,
                commentaire=match.commentaire,
                passed_prefilter=match.passed_prefilter,
            ))

        match_scores.sort(key=lambda m: m.score_global or 0, reverse=True)

        log.info(f"✅ Found {len(match_scores)} matches for CV {cv_id}")

        return CVMatchResponse(
            cv_id=cv.id,
            cv_resource_id=cv.resource_id,
            total_opportunities_analyzed=len(opportunities),
            total_matches_found=len(match_scores),
            matches=match_scores
        )

    except HTTPException:
        raise
    except Exception as e:
        log.error(f"Failed to find opportunities for CV {cv_id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to find opportunities: {str(e)}"
        )


# ========== Phase 3: Upload + Match ==========
# TODO: Implement POST /cvs/upload-and-match


# ========== Phase 4: CRUD Operations ==========
# TODO: Implement POST /cvs (upload without matching)
# TODO: Implement DELETE /cvs/{cv_id}
