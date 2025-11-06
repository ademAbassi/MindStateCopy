# ai/src/agents/recruiter/services/coarse_filter.py

from ai.src.agents.recruiter.prompts import Prompt
from ai.src.agents.recruiter.services.llm_service import LLMService
from ai.src.agents.recruiter.utils.logger import log


class CoarseFilter:
    """ Filter opportunities or profiles using lightweight LLM-based matching """

    def __init__(self, llm_service: LLMService):
        self.llm = llm_service

    # ---------- CV → Opportunities ----------
    def shortlist_opportunities(self, cv_analysis: dict, opportunities_lite: list[dict]) -> list[int]:
        """ Filter and return IDs of opportunities matching a given CV """
        log.info(f"Filtering {len(opportunities_lite)} opportunities for CV...")

        prompt = Prompt.filter_opportunities(cv_analysis, opportunities_lite)
        parsed = self.llm.call_llm_json(prompt)

        ids = [m["id"] for m in parsed.get("matches", []) if isinstance(m.get("id"), int)]
        log.info(f"Filtered opportunities: {ids}")
        return ids

    # ---------- Opportunity → Profiles ----------
    def shortlist_profiles(self, opportunity: dict, profiles_lite: list[dict]) -> list[int]:
        """ Filter and return IDs of profiles matching a given opportunity """
        log.info(f"Filtering {len(profiles_lite)} profiles for opportunity...")

        prompt = Prompt.filter_profiles(opportunity, profiles_lite)
        parsed = self.llm.call_llm_json(prompt)

        ids = [m["id"] for m in parsed.get("matches", []) if isinstance(m.get("id"), int)]
        log.info(f"Filtered profiles: {ids}")
        return ids
