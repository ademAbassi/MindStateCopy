# ai/src/agents/recruiter/services/opportunity_normalization.py

from sqlalchemy.orm import Session
from ai.src.agents.recruiter.prompts import Prompt
from ai.src.agents.recruiter.db.models import JobDescription
from ai.src.agents.recruiter.services.llm_service import LLMService
from ai.src.agents.recruiter.utils.logger import log


class OpportunityNormalization:
    """Service that handles normalization of job descriptions (opportunities) using the LLM."""

    def __init__(self, db: Session, llm_service: LLMService):
        self.db = db
        self.llm = llm_service

    def normalize(self, raw_text: str, resource_id: str) -> JobDescription:
        """ Normalize a raw job description text using the LLM and persist results in the DB """

        log.info(f"Starting opportunity normalization for resource_id={resource_id}")

        prompt = Prompt.opportunity_normalization({"description": raw_text})
        parsed = self.llm.call_llm_json(prompt)
        analysis = parsed.get("Analyse", [{}])[0]

        job = JobDescription(
            file_path=f"{resource_id}.txt",
            raw_text=raw_text,
            analysis_json= analysis,
            category_specific=analysis.get("catégorie_spécifique"),
            category_global=analysis.get("catégorie_globale"),
            stack_principal=analysis.get("stack_principal"),
            competences_principales=analysis.get("compétences_principales"),
            competences_peripheriques=analysis.get("compétences_périphériques"),
            seniorite_souhaitee=analysis.get("séniorité_souhaitée"),
            secteurs_cibles=analysis.get("secteurs_ciblés"),
        )

        self.db.add(job)
        self.db.commit()
        self.db.refresh(job)

        log.info(f"✅ JobDescription {resource_id} normalized and stored (id={job.id})")
        return job
