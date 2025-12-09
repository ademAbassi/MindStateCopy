import re
import json
import logging
from typing import List, Dict, Any
from dataclasses import dataclass
from openai import OpenAI

logger = logging.getLogger(__name__)

@dataclass
class CollectedData:
    user_input: str
    company: str
    lien_url: str
    date_heure: str
    contenu_nettoye: str

class DataCleaner:
    """Simple text cleaning utility."""
    @staticmethod
    def clean_text(text: str) -> str:
        if not text:
            return ""
        text = re.sub(r"\s+", " ", text)
        text = re.sub(r'[\x00-\x1f\x7f-\x9f]', "", text)
        text = text.replace('"', "'").replace("\n", " ").replace("\r", "")
        return text.strip()

class WebSearchTool:
    """
    Autonomous web search tool:
    - Agent decides number of searches and sources.
    - Returns JSON with title, url, content.
    """

    def __init__(self, client: OpenAI, model_name: str, enable_cache: bool = True):
        self.client = client
        self.model = model_name
        self.enable_cache = enable_cache
        self.cache: Dict[str, List[Dict[str, Any]]] = {}
        self.last_results: List[Dict[str, Any]] = []

    def _normalize(self, q: str) -> str:
        return q.strip().lower()

    def search(self, query: str) -> List[Dict[str, Any]]:
        normalized = self._normalize(query)
        if self.enable_cache and normalized in self.cache:
            self.last_results = self.cache[normalized]
            for r in self.last_results:
                if r.get("url"):
                    logger.info("[LINK] %s", r["url"])
            return self.last_results

        prompt = f"""
You are an expert autonomous web research agent.

Task:
Search the public internet for:
"{query}"

Decide by yourself how many sources are necessary
to provide a complete and reliable answer.

Each entry must contain:
"title", "url", "content" (3-6 sentences)
Output ONLY pure JSON:
[
  {{"title": "...", "url": "https://...", "content": "..."}},
  ...
]

Do NOT add commentary.
"""

        try:
            response = self.client.responses.create(
                model=self.model,
                input=prompt,
                tools=[{"type": "web_search_preview"}],
                max_output_tokens=4096,
            )

            raw = getattr(response, "output_text", "") or ""
            if raw == "":
                for out in response.output:
                    if hasattr(out, "content"):
                        for c in out.content:
                            if getattr(c, "type", "") == "output_text":
                                raw += c.text or ""

            json_match = re.search(r"\[[\s\S]*\]", raw)
            if not json_match:
                self.last_results = []
                return []

            results = json.loads(json_match.group())
            if not isinstance(results, list):
                self.last_results = []
                return []

            self.last_results = results
            if self.enable_cache:
                self.cache[normalized] = results

            for r in self.last_results:
                if r.get("url"):
                    logger.info("[LINK] %s", r["url"])

            return self.last_results

        except Exception:
            self.last_results = []
            return []
