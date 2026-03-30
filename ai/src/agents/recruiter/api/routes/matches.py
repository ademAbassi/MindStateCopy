# ai/src/agents/recruiter/api/routes/matches.py
from fastapi import APIRouter, Depends, HTTPException, status, Query, Request
from sqlalchemy.orm import Session
from typing import Optional, List

from ...db.models import Match, CV, JobDescription
from ...utils.logger import log
from ...utils.auth import get_current_user_id

from ai.src.data.db import get_db


router = APIRouter(prefix="/api/matches", tags=["Recruiter Agent"])


# ========== Phase 5: Match History ==========

@router.get("", response_model=List[dict], tags=["Matches"])
def list_matches(
    request: Request,
    cv_id: Optional[int] = Query(None, description="Filter by CV ID"),
    jd_id: Optional[int] = Query(None, description="Filter by Job Description ID"),
    min_score: Optional[float] = Query(None, ge=0.0, le=1.0, description="Minimum global score"),
    recommendation: Optional[str] = Query(None, description="Filter by recommendation (Go, À challenger, Non pertinent)"),
    limit: int = Query(100, ge=1, le=500, description="Maximum number of matches to return"),
    db: Session = Depends(get_db)
):
    """
    List all matches with optional filters.
    Returns match history with CV and JD information.
    """
    user_id = get_current_user_id(request)
    try:
        # Build query — always scoped to the calling user
        query = db.query(Match).join(CV, Match.cv_id == CV.id).join(JobDescription, Match.jd_id == JobDescription.id)
        query = query.filter(Match.user_id == user_id)
        
        # Apply optional filters
        if cv_id is not None:
            query = query.filter(Match.cv_id == cv_id)
        
        if jd_id is not None:
            query = query.filter(Match.jd_id == jd_id)
        
        if min_score is not None:
            query = query.filter(Match.score_global >= min_score)
        
        if recommendation:
            query = query.filter(Match.recommendation.ilike(f"%{recommendation}%"))
        
        # Order by score descending and limit
        matches = query.order_by(Match.score_global.desc()).limit(limit).all()
        
        log.info(f"Retrieved {len(matches)} matches for user {user_id}")
        
        # Format response
        result = []
        for match in matches:
            cv = match.cv
            jd = match.job_description
            
            result.append({
                "match_id": match.id,
                "cv_id": match.cv_id,
                "cv_resource_id": cv.resource_id if cv else None,
                "cv_category": cv.category_specific if cv else None,
                "jd_id": match.jd_id,
                "jd_resource_id": jd.resource_id if jd else None,
                "jd_title": jd.category_specific if jd else None,
                "category_match_score": match.category_match_score,
                "matching_competences_global": match.matching_competences_global,
                "matching_seniorite": match.matching_seniorite,
                "matching_secteur": match.matching_secteur,
                "score_global": match.score_global,
                "recommendation": match.recommendation,
                "passed_prefilter": match.passed_prefilter,
                "created_at": match.created_at
            })
        
        return result
        
    except Exception as e:
        log.error(f"Error listing matches: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve matches: {str(e)}"
        )


@router.get("/{match_id}", response_model=dict, tags=["Matches"])
def get_match_by_id(match_id: int, request: Request, db: Session = Depends(get_db)):
    """
    Get detailed match information by match ID.
    Includes full scoring breakdown with calculation equations.
    """
    user_id = get_current_user_id(request)
    try:
        match = db.query(Match).filter(Match.id == match_id, Match.user_id == user_id).first()
        
        if not match:
            log.warning(f"Match with id={match_id} not found")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Match with id {match_id} not found"
            )
        
        cv = match.cv
        jd = match.job_description
        
        log.info(f"Retrieved match id={match_id}")
        
        return {
            "match_id": match.id,
            "created_at": match.created_at,
            
            # CV Information
            "cv": {
                "id": match.cv_id,
                "resource_id": cv.resource_id if cv else None,
                "category_specific": cv.category_specific if cv else None,
                "category_global": cv.category_global if cv else None,
                "seniorite": cv.seniorite if cv else None,
                "annee_experience": cv.annee_experience if cv else None,
            },
            
            # Job Description Information
            "job_description": {
                "id": match.jd_id,
                "resource_id": jd.resource_id if jd else None,
                "category_specific": jd.category_specific if jd else None,
                "category_global": jd.category_global if jd else None,
                "seniorite_souhaitee": jd.seniorite_souhaitee if jd else None,
            },
            
            # Scoring Details
            "scores": {
                "category_match_score": match.category_match_score,
                "matching_competences_principales": match.matching_competences_principales,
                "matching_competences_peripheriques": match.matching_competences_peripheriques,
                "matching_competences_global": match.matching_competences_global,
                "matching_seniorite": match.matching_seniorite,
                "matching_secteur": match.matching_secteur,
                "score_global": match.score_global,
            },
            
            # Calculation Equations (for transparency)
            "equations": {
                "equation_calcul_categorie": match.equation_calcul_categorie,
                "equation_calcul_competences_principales": match.equation_calcul_competences_principales,
                "equation_calcul_competences_peripheriques": match.equation_calcul_competences_peripheriques,
                "equation_calcul_competences": match.equation_calcul_competences,
                "equation_calcul_seniorite": match.equation_calcul_seniorite,
                "equation_calcul_secteur": match.equation_calcul_secteur,
                "equation_calcul_score_global": match.equation_calcul_score_global,
            },
            
            # Recommendation
            "recommendation": match.recommendation,
            "commentaire": match.commentaire,
            "passed_prefilter": match.passed_prefilter,
            "categorie_specifique_candidat": match.categorie_specifique_candidat
        }
        
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"Error retrieving match {match_id}: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve match: {str(e)}"
        )
