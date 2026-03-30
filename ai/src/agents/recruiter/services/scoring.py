# ai/src/agents/recruiter/services/scoring.py
from sqlalchemy.orm import Session
from ..prompts import Prompt
from ..db.models import Match
from ..services.llm_service import LLMService
from ..utils.logger import log


class Scoring:
    """ Compute detailed similarity scores between CVs and job opportunities """

    def __init__(self, db: Session, llm_service: LLMService):
        self.db = db
        self.llm = llm_service

    def score_cv_against_opportunities(self, cv_analysis: dict, cv_category: str, opportunities: list[dict], cv_id: int, user_id: str):
        """
        Run 4-axis matching between a CV and multiple opportunities.
        Persist each result in the Match table.
        """
        log.info(f"Scoring {len(opportunities)} opportunities for CV id={cv_id}...")

        # Delete old matches for this CV scoped to this user only
        deleted_count = self.db.query(Match).filter(Match.cv_id == cv_id, Match.user_id == user_id).delete()
        if deleted_count > 0:
            log.info(f"Deleted {deleted_count} existing matches for CV {cv_id}")

        prompt = Prompt.similarity(opportunities, cv_analysis, cv_category)
        parsed = self.llm.call_llm_json(prompt)
        matches = parsed.get("matches", [])
        results = []

        for m in matches:
            jd_id = self._resolve_opportunity_id(m.get("besoin_id"))
            score = Match(
                jd_id=jd_id,
                cv_id=cv_id,
                user_id=user_id,
                category_match_score=m.get("matching_categorie"),
                matching_competences_principales=m.get("matching_competences_principales"),
                matching_competences_peripheriques=m.get("matching_competences_périphériques"),
                matching_competences_global=m.get("matching_competences_global"),
                matching_seniorite=m.get("matching_seniorite"),
                matching_secteur=m.get("matching_secteur"),
                score_global=m.get("score_global"),
                recommendation=m.get("recommandation"),
                commentaire=m.get("commentaire"),
                passed_prefilter=(m.get("matching_categorie", 0) >= 0.5),
            )
            self.db.add(score)
            results.append(score)

        self.db.commit()
        log.info(f"✅ {len(results)} match scores stored for CV {cv_id}")
        return results

    # -------- helper --------
    @staticmethod
    def _resolve_opportunity_id(besoin_id):
        """Convert besoin_id to integer if needed."""
        try:
            return int(besoin_id)
        except (TypeError, ValueError):
            return None


    def score_opportunity_against_profiles(self, opportunity_analysis: dict, opportunity_category: str, profiles: list[dict], jd_id: int, user_id: str):
        """
        Run 4-axis matching between a Job Description and multiple CV profiles.
        Persist each result in the Match table
        """
        log.info(f"Scoring {len(profiles)} profiles for JD id={jd_id}...")

        # Delete existing matches for this JD scoped to this user only
        deleted_count = self.db.query(Match).filter(Match.jd_id == jd_id, Match.user_id == user_id).delete()
        if deleted_count > 0:
            log.info(f"Deleted {deleted_count} existing matches for JD {jd_id}")

        prompt = Prompt.match_opportunity(opportunity_category, opportunity_analysis, profiles)
        parsed = self.llm.call_llm_json(prompt)
        matches = parsed.get("matches", [])
        results = []

        for m in matches:
            cv_id = m.get("profile_id")
            if not cv_id or not isinstance(cv_id, int):
                log.warning(f"Invalid profile_id in match result: {cv_id}")
                continue

            score = Match(
                jd_id=jd_id,
                cv_id=cv_id,
                user_id=user_id,
                category_match_score=m.get("matching_categorie"),
                matching_competences_principales=m.get("matching_competences_principales"),
                matching_competences_peripheriques=m.get("matching_competences_périphériques"),
                matching_competences_global=m.get("matching_competences_global"),
                matching_seniorite=m.get("matching_seniorite"),
                matching_secteur=m.get("matching_secteur"),
                score_global=m.get("score_global"),
                recommendation=m.get("recommandation"),
                commentaire=m.get("commentaire"),
                categorie_specifique_candidat=m.get("catégorie_spécifique_candidat"),
                passed_prefilter=(m.get("matching_categorie", 0) >= 0.5),

                equation_calcul_categorie=m.get("equation_calcul_categorie"),
                equation_calcul_competences_principales=m.get("equation_calcul_competences_principales"),
                equation_calcul_competences_peripheriques=m.get("equation_calcul_competences_périphériques"),
                equation_calcul_competences=m.get("equation_calcul_competences"),
                equation_calcul_seniorite=m.get("equation_calcul_seniorite"),
                equation_calcul_secteur=m.get("equation_calcul_secteur"),
                equation_calcul_score_global=m.get("equation_calcul_score_global"),
            )
            self.db.add(score)
            results.append(score)

        self.db.commit()
        log.info(f"✅ {len(results)} match scores stored for JD {jd_id}")
        return results
