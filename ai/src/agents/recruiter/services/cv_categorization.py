# ai/src/agents/recruiter/services/cv_categorization.py
from sqlalchemy.orm import Session
from ai.src.agents.recruiter.prompts import Prompt
from ai.src.agents.recruiter.db.models import CV
from ai.src.agents.recruiter.services.llm_service import LLMService
from ai.src.agents.recruiter.utils.logger import log


class CVCategorizationService:
    """ Service that handles CV analysis and categorization using the LLM """

    def __init__(self, db: Session, llm_service: LLMService):
        self.db = db
        self.llm = llm_service

    def categorize(self, resume_json, resource_id) -> CV:
        """ Analyze and categorize a candidate CV, persist results in DB, and return the CV instance """
        log.info(f"Starting CV categorization for resource_id={resource_id}")

        prompt = Prompt.cv_categorization(resume_json, resource_id)
        parsed = self.llm.call_llm_json(prompt)
        analysis = parsed.get("Analyse", [{}])[0]

        cv = CV(
            raw_text=str(resume_json),
            analysis_json=analysis,
            category_specific=analysis.get("catégorie_spécifique"),
            category_global=analysis.get("catégorie_globale"),
            stack_principal=analysis.get("stack_principal"),
            competences_principales=analysis.get("compétences_principales"),
            competences_peripheriques=analysis.get("compétences_périphériques"),
            experiences_precedentes=analysis.get("expériences_précédentes"),
            fraicheur_competences=analysis.get("fraicheur_compétences"),
            seniorite=analysis.get("séniorité"),
            annee_experience=analysis.get("année_expérience"),
            secteur_experience=analysis.get("secteur_experience"),
            langues=analysis.get("langues"),
            diplomes_formations_certificats=analysis.get("diplomes_formations_certificats"),
        )

        self.db.add(cv)
        self.db.commit()
        self.db.refresh(cv)

        log.info(f"CV {resource_id} successfully categorized and stored (id={cv.id})")
        return cv
