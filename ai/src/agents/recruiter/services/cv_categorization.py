# ai/src/agents/recruiter/services/cv_categorization.py
from ai.src.agents.recruiter.prompts import Prompt
from ai.src.agents.recruiter.services.llm_service import LLMService
from ai.src.agents.recruiter.utils.logger import log


class CVCategorizationService:
    """ Service that handles CV analysis and categorization using the LLM """

    def __init__(self, llm_service: LLMService):
        self.llm = llm_service

    def categorize(self, raw_text: str, resource_id: str) -> dict:
        """ Analyze and categorize a candidate CV using LLM """
        log.info(f"Starting CV categorization for resource_id={resource_id}")

        prompt = Prompt.cv_categorization(raw_text, resource_id)
        parsed = self.llm.call_llm_json(prompt)
        analysis = parsed.get("Analyse", [{}])[0]

        log.info(f"CV {resource_id} successfully categorized")
        return analysis