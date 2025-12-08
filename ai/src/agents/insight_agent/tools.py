import re
import json
import logging
from typing import List, Dict, Any
from dataclasses import dataclass
from openai import OpenAI

logger = logging.getLogger(__name__)


# =====================================================================
# 📌 STRUCTURE DONNÉES COLLECTÉES
# =====================================================================
@dataclass
class CollectedData:
    user_input: str
    secteur: str
    company: str
    lien_url: str
    date_heure: str
    contenu_nettoye: str


# =====================================================================
# 📌 DATA CLEANER
# =====================================================================
class DataCleaner:
    @staticmethod
    def clean_text(text: str) -> str:
        if not text:
            return ""
        text = re.sub(r"\s+", " ", text)
        text = re.sub(r'[\x00-\x1f\x7f-\x9f]', "", text)
        text = text.replace('"', "'").replace("\n", " ").replace("\r", "")
        return text.strip()


# =====================================================================
# 📌 EXTRACTORS
# =====================================================================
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

Respond with only the company name.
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


# =====================================================================
# 📌 RELEVANCE FILTER
# =====================================================================
class RelevanceFilter:
    def __init__(self, client: OpenAI, model: str):
        self.client = client
        self.model = model

    def score(self, query: str, content: str) -> float:
        prompt = f"""
Evaluate relevance:

Query: {query}
Content: {content[:800]}

Respond ONLY with a number between 0.0 and 1.0.
"""
        try:
            resp = self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0
            )
            val = resp.choices[0].message.content.strip()
            m = re.search(r"0?\.\d+|1\.0|0", val)
            return float(m.group()) if m else 0.0
        except Exception:
            return 0.0


# =====================================================================
# 📌 WEB SEARCH TOOL — OPTION A (NO LIMITS)
# =====================================================================
class WebSearchTool:

    """
    Nouvelle logique :
    - L'agent décide seul du nombre de liens à extraire.
    - Aucun plafond n'est imposé.
    - La liste renvoyée peut être de taille variable.
    """

    def __init__(self, client: OpenAI, model_name: str, enable_cache: bool = True):
        self.client = client
        self.model = model_name
        self.enable_cache = enable_cache
        self.cache: Dict[str, List[Dict[str, Any]]] = {}
        self.last_results: List[Dict[str, Any]] = []

    def _normalize_query(self, q: str) -> str:
        return q.strip().lower()

    def search(self, query: str) -> List[Dict[str, Any]]:
        normalized = self._normalize_query(query)

        # (1) CACHE
        if self.enable_cache and normalized in self.cache:
            self.last_results = self.cache[normalized]

            for r in self.last_results:
                url = r.get("url")
                if url:
                    logger.info("[LINK] %s", url)

            return self.last_results

        # (2) RECHERCHE WEB SANS LIMITE FIXE
        prompt = f"""
You are a senior web research expert.

Task:
Search the public internet for:

"{query}"

Determine **BY YOURSELF** how many sources are required
to produce a complete, accurate, reliable answer.

Rules:
- Retrieve AS MANY LINKS AS NECESSARY.
- No minimum, no maximum — use your own judgment.
- Each entry must contain:
  - "title"
  - "url"
  - "content": 3 to 6 full, well-written sentences.
- Use the web_search_preview tool.
- Output **ONLY clean JSON** in the format:

[
  {{
    "title": "...",
    "url": "https://...",
    "content": "Full summary..."
  }},
  ...
]

Do NOT justify.
Do NOT comment.
Return ONLY the JSON array.
"""

        try:
            response = self.client.responses.create(
                model=self.model,
                input=prompt,
                tools=[{"type": "web_search_preview"}],
                max_output_tokens=4096,
            )

            raw_text = getattr(response, "output_text", "") or ""

            # fallback extraction
            if raw_text == "":
                for out in response.output:
                    if hasattr(out, "content"):
                        for c in out.content:
                            if getattr(c, "type", "") == "output_text":
                                raw_text += c.text or ""

            # Extract JSON array
            json_match = re.search(r"\[[\s\S]*\]", raw_text)
            if not json_match:
                self.last_results = []
                return []

            results = json.loads(json_match.group())
            if not isinstance(results, list):
                self.last_results = []
                return []

            self.last_results = results

            # store in cache
            if self.enable_cache:
                self.cache[normalized] = results

            # log only links
            for r in self.last_results:
                url = r.get("url")
                if url:
                    logger.info("[LINK] %s", url)

            return self.last_results

        except Exception:
            self.last_results = []
            return []
