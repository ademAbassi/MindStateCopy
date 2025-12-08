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
    secteur: str
    company: str
    lien_url: str
    date_heure: str
    contenu_nettoye: str

class DataCleaner:
    @staticmethod
    def clean_text(text: str) -> str:
        if not text:
            return ""
        text = re.sub(r"\s+", " ", text)
        text = re.sub(r'[\x00-\x1f\x7f-\x9f]', "", text)
        text = text.replace('"', "'").replace("\n", " ").replace("\r", "")
        return text.strip()

class SectorExtractor:
    def __init__(self, client: OpenAI, model: str):
        self.client = client
        self.model = model

    def extract(self, text: str) -> str:
        prompt = f"""
Identify the business sector associated with this query:

{text}

Respond with 1 to 3 words only.
"""
        try:
            resp = self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0
            )
            return resp.choices[0].message.content.strip()
        except Exception:
            return "Unknown"

class CompanyExtractor:
    def __init__(self, client: OpenAI, model: str):
        self.client = client
        self.model = model

    def extract(self, text: str) -> str:
        prompt = f"""
Extract the main company mentioned in this query:

{text}

Respond with ONLY the company name.
"""
        try:
            resp = self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0
            )
            return resp.choices[0].message.content.strip()
        except Exception:
            return "Unknown"
        
class RelevanceFilter:
    """
    Autonomous relevance filter:
    The LLM decides if a content block should be kept.
    No fixed thresholds, no hand-coded rules.
    """

    def __init__(self, client: OpenAI, model: str):
        self.client = client
        self.model = model

    def keep(self, query: str, content: str) -> bool:
        prompt = f"""
You are an autonomous research agent.

USER REQUEST:
"{query}"

CONTENT:
"{content[:2000]}"

Task:
Decide if this content should be kept to help answer the user's request.
Consider ANY type of relevance:
direct, indirect, contextual, strategic, sector-related.

Respond ONLY with:
KEEP
or
DROP
"""

        try:
            resp = self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0
            )
            decision = resp.choices[0].message.content.strip().upper()
            return decision == "KEEP"

        except Exception:
            return False
        
class WebSearchTool:
    """
    Autonomous search:
    - The agent determines the number of links needed.
    - Results list has variable length.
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

        # (1) Cache
        if self.enable_cache and normalized in self.cache:
            self.last_results = self.cache[normalized]

            for r in self.last_results:
                url = r.get("url")
                if url:
                    logger.info("[LINK] %s", url)

            return self.last_results

        # (2) Autonomous Web Search
        prompt = f"""
You are a senior autonomous web research agent.

Task:
Search the public internet for:
"{query}"

Determine BY YOURSELF how many sources are necessary
to provide a complete and reliable answer.

Rules:
- Retrieve AS MANY LINKS AS NECESSARY
- No minimum, no maximum
- Each entry must contain:
  "title", "url", and "content" (3 to 6 full sentences)
- Output ONLY pure JSON:
[
  {{
    "title": "...",
    "url": "https://...",
    "content": "..."
  }},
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
                url = r.get("url")
                if url:
                    logger.info("[LINK] %s", url)

            return self.last_results

        except Exception:
            self.last_results = []
            return []
