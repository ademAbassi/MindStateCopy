# ai/src/agents/recruiter/services/opportunity_normalization.py
from ai.src.agents.recruiter.prompts import Prompt
from ai.src.agents.recruiter.services.llm_service import LLMService
from ai.src.agents.recruiter.utils.logger import log


class OpportunityNormalization:
    """Service that handles normalization of job descriptions (opportunities) using the LLM."""

    def __init__(self, llm_service: LLMService):
        self.llm = llm_service

    def normalize(self, raw_text: str, resource_id: str) -> dict:
        """ Normalize a raw job description text using LLM """
        log.info(f"Starting opportunity normalization for resource_id={resource_id}")

        prompt = Prompt.opportunity_normalization({"description": raw_text})
        parsed = self.llm.call_llm_json(prompt)
        analysis = parsed.get("Analyse", [{}])[0]

        log.info(f"✅ JobDescription {resource_id} normalized")
        return analysis