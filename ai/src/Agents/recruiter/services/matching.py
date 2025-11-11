# ai/src/agents/recruiter/services/matching.py
from typing import Optional
from sqlalchemy.orm import Session
from ai.src.agents.recruiter.db.models import JobDescription
from ai.src.agents.recruiter.services.coarse_filter import CoarseFilter
from ai.src.agents.recruiter.services.llm_service import LLMService
from ai.src.agents.recruiter.services.scoring import Scoring
from ai.src.agents.recruiter.api.schemas.match import CVMatchResponse, MatchScore
from ai.src.agents.recruiter.utils.logger import log


class MatchingService:
    def __init__(self, db: Session):
        self.db = db
        self.llm_service = LLMService()
        self.scoring_service = Scoring(db, self.llm_service)
        self.coarse_filter_threshold = 20

    def find_matching_opportunities(self, cv, top_n: Optional[int] = None) -> CVMatchResponse:
        """Reusable logic to find opportunities for a given CV (existing or newly uploaded)."""

        cv_analysis = cv.analysis_json
        jds = self.db.query(JobDescription).filter(
            JobDescription.category_global == cv.category_global
        ).all()

        log.info(f"Found {len(jds)} JDs for category {cv.category_global}")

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
            cv_id=cv.id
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
