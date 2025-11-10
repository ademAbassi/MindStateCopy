# ai/src/agents/recruiter/api/routes/job_descriptions.py
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ai.src.agents.recruiter.api.schemas.match import JDMatchResponse, ProfileMatchScore
from ai.src.agents.recruiter.db import get_db
from ai.src.agents.recruiter.api.schemas.job_description import JobDescriptionSummary, JobDescriptionDetail, JobDescriptionListResponse
from ai.src.agents.recruiter.db.models import CV
from ai.src.agents.recruiter.services.coarse_filter import CoarseFilter
from ai.src.agents.recruiter.services.doument_service import document_service
from ai.src.agents.recruiter.services.llm_service import LLMService
from ai.src.agents.recruiter.services.scoring import Scoring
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
@router.post("/{jd_id}/find-profiles", response_model=JDMatchResponse)
def find_profiles_for_job_description(jd_id: int, db: Session = Depends(get_db)):
    """ Endpoint #6: Find best matching profiles for a Job Description """
    try:
        # Step 1: Get Job Description
        jd = document_service.get_jd(jd_id, db)
        if not jd:
            log.warning(f"Job Description not found: {jd_id}")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Job Description with id {jd_id} not found"
            )

        log.info(f"Finding profiles for JD {jd_id} (category: {jd.category_global})")

        # Step 2: Use stored analysis_json
        jd_analysis = jd.analysis_json

        if not jd_analysis:
            log.error(f"JD {jd_id} has no analysis_json - was it normalized?")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Job Description has not been normalized yet. Please normalize the JD first."
            )

        # Step 3: Filter CVs by category_global
        cvs = db.query(CV).filter(
            CV.category_global == jd.category_global
        ).all()

        log.info(f"Found {len(cvs)} CVs with matching category_global")

        if len(cvs) == 0:
            log.warning(f"No profiles found for category: {jd.category_global}")
            return JDMatchResponse(
                jd_id=jd.id,
                jd_resource_id=jd.resource_id,
                total_profiles_analyzed=0,
                total_matches_found=0,
                matches=[]
            )

        # Step 4: Apply coarse filter if too many results
        coarse_filter_threshold = 20
        if len(cvs) > coarse_filter_threshold:
            log.info(f"Applying coarse filter (>{coarse_filter_threshold} CVs)...")
            llm_service = LLMService()
            coarse_filter = CoarseFilter(llm_service)

            # Prepare opportunity info for filter
            opportunity = {
                "catégorie_spécifique": jd.category_specific,
                "catégorie_globale": jd.category_global,
                "title": jd.category_specific,
                "description": jd.raw_text[:500]  # Truncate for efficiency
            }

            # Prepare profiles lite for filter
            profiles_lite = [
                {
                    "id": cv.id,
                    "title": cv.category_specific,
                    "analysis": cv.analysis_json
                }
                for cv in cvs
            ]

            filtered_ids = coarse_filter.shortlist_profiles(opportunity, profiles_lite)
            cvs = [cv for cv in cvs if cv.id in filtered_ids]
            log.info(f"After coarse filter: {len(cvs)} CVs remain")

        # Step 5: Prepare profiles for detailed scoring
        profiles = []
        for cv in cvs:
            profile = cv.analysis_json.copy() if cv.analysis_json else {}
            profile["id"] = cv.id
            profile["profile_id"] = cv.id
            profiles.append(profile)

        # Step 6: Run detailed scoring
        log.info(f"Running detailed scoring for {len(profiles)} profiles...")
        llm_service = LLMService()
        scoring_service = Scoring(db, llm_service)

        matches = scoring_service.score_opportunity_against_profiles(
            opportunity_analysis=jd_analysis,
            opportunity_category=jd.category_specific,
            profiles=profiles,
            jd_id=jd_id
        )

        # Step 7: Convert to response format and sort by score_global
        profile_scores = []
        for match in matches:
            # Get CV info for response
            cv = next((c for c in cvs if c.id == match.cv_id), None)
            profile_scores.append(ProfileMatchScore(
                cv_id=match.cv_id,
                cv_resource_id=cv.resource_id if cv else None,
                cv_category=cv.category_specific if cv else None,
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

        # Sort by score_global (descending)
        profile_scores.sort(key=lambda m: m.score_global or 0, reverse=True)

        log.info(f"✅ Found {len(profile_scores)} matches for JD {jd_id}")

        return JDMatchResponse(
            jd_id=jd.id,
            jd_resource_id=jd.resource_id,
            total_profiles_analyzed=len(profiles),
            total_matches_found=len(profile_scores),
            matches=profile_scores
        )

    except HTTPException:
        raise
    except Exception as e:
        log.error(f"Failed to find profiles for JD {jd_id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to find profiles: {str(e)}"
        )

# ========== Phase 3: Upload + Match ==========
# TODO: Implement POST /job-descriptions/create-and-match


# ========== Phase 4: CRUD Operations ==========
# TODO: Implement POST /job-descriptions (upload without matching)
# TODO: Implement DELETE /job-descriptions/{jd_id}
