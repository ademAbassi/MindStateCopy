import csv
import os
import re
import json
from datetime import datetime
from typing import List, Dict, Any
from dataclasses import dataclass
from openai import OpenAI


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
# 📌 CSV MANAGER
# =====================================================================
class CSVManager:
    def __init__(self, csv_path: str):
        self.csv_path = csv_path
        self.init_csv()

    def init_csv(self):
        if not os.path.exists(self.csv_path):
            with open(self.csv_path, "w", newline="", encoding="utf-8") as f:
                writer = csv.writer(f)
                writer.writerow([
                    "user_input", "secteur", "company",
                    "url", "date_heure", "contenu_nettoye"
                ])

    def save_batch(self, data_list: List[CollectedData]):
        with open(self.csv_path, "a", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            for d in data_list:
                writer.writerow([
                    d.user_input,
                    d.secteur,
                    d.company,
                    d.lien_url,
                    d.date_heure,
                    d.contenu_nettoye
                ])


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
        except:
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
        except:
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
        except:
            return 0.0


# =====================================================================
# 📌 JSON LOGGER (NOUVEAU)
# =====================================================================
class JSONLogger:
    """
    Stocke chaque résultat web search dans un fichier .jsonl
    (1 JSON par ligne).
    """

    def __init__(self, filepath: str = "websearch_raw.jsonl"):
        self.filepath = filepath
        # create file if not exists
        if not os.path.exists(self.filepath):
            open(self.filepath, "w", encoding="utf-8").close()

    def log_entry(self, entry: dict):
        try:
            with open(self.filepath, "a", encoding="utf-8") as f:
                f.write(json.dumps(entry, ensure_ascii=False) + "\n")
        except Exception as e:
            print("❌ JSONLogger error:", e)

    def log_many(self, entries: list):
        for e in entries:
            self.log_entry(e)


# =====================================================================
# 📌 REAL WEB SEARCH TOOL (avec web_search_preview)
# =====================================================================
class WebSearchTool:
    """
    REAL web search using OpenAI's web_search_preview tool.
    Returns real URLs + real content.
    """

    def __init__(self, client: OpenAI, model_name: str, log_path: str = "websearch_raw.jsonl"):
        self.client = client
        self.model = model_name
        self.logger = JSONLogger(log_path)

    def search(self, query: str, num_results: int = 5) -> List[Dict[str, Any]]:

        prompt = f"""
You are a web research assistant.

Search the public internet for the following user query:

\"{query}\"

Then return EXACTLY {num_results} of the MOST relevant web pages as a JSON array:

[
  {{
    "title": "...",
    "url": "https://...",
    "source": "domain.com",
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

            # fallback if output_text missing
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
                print("❌ WebSearchTool: no JSON in output")
                return []

            results = json.loads(json_match.group())

            # → Enregistre chaque JSON dans le fichier .jsonl
            self.logger.log_many(results)

            return results[:num_results] if isinstance(results, list) else []

        except Exception as e:
            print("❌ WebSearch error:", e)
            return []
