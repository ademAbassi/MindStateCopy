import re
import json
import logging
from typing import List, Dict, Any
from dataclasses import dataclass
from openai import OpenAI

logger = logging.getLogger(__name__)


# =====================================================================
# 📌 STRUCTURE DES DONNÉES COLLECTÉES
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
# 📌 SECTOR EXTRACTOR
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


# =====================================================================
# 📌 COMPANY EXTRACTOR
# =====================================================================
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
# 📌 WEB SEARCH TOOL (avec cache mémoire + logging)
# =====================================================================
class WebSearchTool:
    """
    REAL web search using OpenAI's web_search_preview tool.
    - Ne logge plus sur disque.
    - Stocke les résultats en cache mémoire.
    """

    def __init__(self, client: OpenAI, model_name: str, enable_cache: bool = True):
        self.client = client
        self.model = model_name
        self.enable_cache = enable_cache

        # cache[normalized_query] = list[{"title", "url", "content"}]
        self.cache: Dict[str, List[Dict[str, Any]]] = {}
        self.last_results: List[Dict[str, Any]] = []

        logger.info("WebSearchTool initialisé (cache en mémoire, no JSONL)")

    def _normalize_query(self, query: str) -> str:
        return query.strip().lower()

    def search(self, query: str, num_results: int = 5) -> List[Dict[str, Any]]:
        normalized = self._normalize_query(query)
        logger.info("WebSearchTool.search(query=%r, num_results=%d)", query, num_results)

        # 1) cache en mémoire
        if self.enable_cache and normalized in self.cache:
            results = self.cache[normalized]
            self.last_results = results[:num_results]
            logger.info(
                "[CACHE] %d résultats trouvés pour %r",
                len(self.last_results),
                query,
            )
            for r in self.last_results:
                url = r.get("url")
                if url:
                    logger.info("  - %s", url)
            return self.last_results

        # 2) sinon : appel réel web_search_preview
        logger.info("Pas dans le cache → appel web_search_preview pour %r", query)

        prompt = f"""
You are a web research assistant.

Search the public internet for the following user query:

\"{query}\"

Then return EXACTLY {num_results} of the MOST relevant web pages as a JSON array:

[
  {{
    "title": "...",
    "url": "https://...",
    "content": "3 to 8 full sentences summarizing ONLY the relevant parts."
  }}
]

Rules:
- Use web_search_preview tool.
- URLs must be REAL & working.
- content must be FULL sentences (no ... truncation)
- Output ONLY clean JSON.
"""

        try:
            response = self.client.responses.create(
                model=self.model,
                input=prompt,
                tools=[{"type": "web_search_preview"}],
                max_output_tokens=2048,
            )

            raw_text = getattr(response, "output_text", None)

            if raw_text is None:
                parts = []
                for out in response.output:
                    if hasattr(out, "content"):
                        for c in out.content:
                            if getattr(c, "type", "") == "output_text":
                                txt = getattr(c, "text", "")
                                if isinstance(txt, str):
                                    parts.append(txt)
                raw_text = "\n".join(parts)

            json_match = re.search(r"\[[\s\S]*\]", raw_text)
            if not json_match:
                logger.error("WebSearchTool: no JSON in output")
                self.last_results = []
                return []

            results = json.loads(json_match.group())
            if not isinstance(results, list):
                logger.error("WebSearchTool: JSON is not a list")
                self.last_results = []
                return []

            logger.info("WebSearchTool: %d résultats bruts reçus du modèle", len(results))

            # on garde tout en cache mémoire
            if self.enable_cache:
                self.cache[normalized] = results
                logger.info("Résultats ajoutés au cache pour %r", normalized)

            self.last_results = results[:num_results]

            logger.info(
                "[WEB] %d résultats renvoyés pour %r",
                len(self.last_results),
                query,
            )
            for r in self.last_results:
                url = r.get("url")
                if url:
                    logger.info("  - %s", url)

            return self.last_results

        except Exception as e:
            logger.exception("WebSearch error: %s", e)
            self.last_results = []
            return []
