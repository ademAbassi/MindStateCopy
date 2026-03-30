# ai/src/agents/recruiter/services/matching.py
from typing import Optional
from sqlalchemy.orm import Session
from ..db.models import JobDescription, CV
from ..services.coarse_filter import CoarseFilter
from ..services.llm_service import LLMService
from ..services.scoring import Scoring
from ..api.schemas.match import CVMatchResponse, MatchScore, JDMatchResponse, ProfileMatchScore
from ..utils.logger import log


class MatchingService:
    def __init__(self, db: Session):
        self.db = db
        self.llm_service = LLMService()
        self.scoring_service = Scoring(db, self.llm_service)
        self.coarse_filter_threshold = 20

    def find_matching_opportunities(self, cv, top_n: Optional[int] = None) -> CVMatchResponse:
        """Reusable logic to find opportunities for a given CV (existing or newly uploaded)."""

        cv_analysis = cv.analysis_json
        user_id = cv.user_id

        jds = self.db.query(JobDescription).filter(
            JobDescription.category_global == cv.category_global,
            JobDescription.user_id == user_id
        ).all()

        log.info(f"Found {len(jds)} JDs for category {cv.category_global} and user {user_id}")

        if not jds:
            return CVMatchResponse(
                cv_id=cv.id,
                cv_resource_id=cv.resource_id,
                total_opportunities_analyzed=0,
                total_matches_found=0,
                matches=[]
            )

        # Coarse filter
        if len(jds) > self.coarse_filter_threshold:
            log.info(f"Applying coarse filter (>{self.coarse_filter_threshold} JDs)...")
            jds_lite = [
                {"id": jd.id, "title": jd.category_specific, "description": jd.raw_text[:500]}
                for jd in jds
            ]
            coarse_filter = CoarseFilter(self.llm_service)
            filtered_ids = coarse_filter.shortlist_opportunities(cv_analysis, jds_lite)
            jds = [jd for jd in jds if jd.id in filtered_ids]

        # Prepare opportunities
        opportunities = []
        for jd in jds:
            opp = jd.analysis_json.copy() if jd.analysis_json else {}
            opp["id"] = jd.id
            opportunities.append(opp)

        # Scoring
        matches = self.scoring_service.score_cv_against_opportunities(
            cv_analysis=cv_analysis,
            cv_category=cv.category_specific,
            opportunities=opportunities,
            cv_id=cv.id,
            user_id=user_id
        )

        # Build response
        match_scores = [
            MatchScore(
                jd_id=m.jd_id,
                jd_title=next((j.category_specific for j in jds if j.id == m.jd_id), None),
                category_match_score=m.category_match_score,
                matching_competences_principales=m.matching_competences_principales,
                matching_competences_peripheriques=m.matching_competences_peripheriques,
                matching_competences_global=m.matching_competences_global,
                matching_seniorite=m.matching_seniorite,
                matching_secteur=m.matching_secteur,
                score_global=m.score_global,
                recommendation=m.recommendation,
                commentaire=m.commentaire,
                passed_prefilter=m.passed_prefilter,
            )
            for m in matches
        ]

        match_scores.sort(key=lambda m: m.score_global or 0, reverse=True)

        if top_n:
            match_scores = match_scores[:top_n]

        return CVMatchResponse(
            cv_id=cv.id,
            cv_resource_id=cv.resource_id,
            total_opportunities_analyzed=len(opportunities),
            total_matches_found=len(match_scores),
            matches=match_scores
        )

    def find_matching_profiles(self, jd, top_n: Optional[int] = None) -> JDMatchResponse:
        """Reusable logic to find profiles for a given Job Description (existing or newly uploaded)."""

        jd_analysis = jd.analysis_json
        user_id = jd.user_id

        cvs = self.db.query(CV).filter(
            CV.category_global == jd.category_global,
            CV.user_id == user_id
        ).all()

        log.info(f"Found {len(cvs)} CVs for category {jd.category_global} and user {user_id}")

        if not cvs:
            return JDMatchResponse(
                jd_id=jd.id,
                jd_resource_id=jd.resource_id,
                total_profiles_analyzed=0,
                total_matches_found=0,
                matches=[]
            )

        # Coarse filter
        if len(cvs) > self.coarse_filter_threshold:
            log.info(f"Applying coarse filter (>{self.coarse_filter_threshold} CVs)...")
            opportunity = {
                "catégorie_spécifique": jd.category_specific,
                "catégorie_globale": jd.category_global,
                "title": jd.category_specific,
                "description": jd.raw_text[:500]
            }
            profiles_lite = [
                {"id": cv.id, "title": cv.category_specific, "analysis": cv.analysis_json}
                for cv in cvs
            ]
            coarse_filter = CoarseFilter(self.llm_service)
            filtered_ids = coarse_filter.shortlist_profiles(opportunity, profiles_lite)
            cvs = [cv for cv in cvs if cv.id in filtered_ids]

        # Prepare profiles
        profiles = []
        for cv in cvs:
            profile = cv.analysis_json.copy() if cv.analysis_json else {}
            profile["id"] = cv.id
            profile["profile_id"] = cv.id
            profiles.append(profile)

        # Scoring
        matches = self.scoring_service.score_opportunity_against_profiles(
            opportunity_analysis=jd_analysis,
            opportunity_category=jd.category_specific,
            profiles=profiles,
            jd_id=jd.id,
            user_id=user_id
        )

        # Build response
        profile_scores = []
        for m in matches:
            cv_obj = next((c for c in cvs if c.id == m.cv_id), None)
            profile_scores.append(
                ProfileMatchScore(
                    cv_id=m.cv_id,
                    cv_resource_id=cv_obj.resource_id if cv_obj else None,
                    cv_category=cv_obj.category_specific if cv_obj else None,
                    cv_file_path=cv_obj.file_path if cv_obj else None,  # <-- AJOUT SEULEMENT ICI
                    category_match_score=m.category_match_score,
                    matching_competences_principales=m.matching_competences_principales,
                    matching_competences_peripheriques=m.matching_competences_peripheriques,
                    matching_competences_global=m.matching_competences_global,
                    matching_seniorite=m.matching_seniorite,
                    matching_secteur=m.matching_secteur,
                    score_global=m.score_global,
                    recommendation=m.recommendation,
                    commentaire=m.commentaire,
                    passed_prefilter=m.passed_prefilter,
                )
            )

        profile_scores.sort(key=lambda m: m.score_global or 0, reverse=True)

        if top_n:
            profile_scores = profile_scores[:top_n]

        return JDMatchResponse(
            jd_id=jd.id,
            jd_resource_id=jd.resource_id,
            total_profiles_analyzed=len(profiles),
            total_matches_found=len(profile_scores),
            matches=profile_scores
        )