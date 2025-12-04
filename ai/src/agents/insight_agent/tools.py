import csv
import os
import re
import json
from datetime import datetime
from typing import List, Dict, Any
from dataclasses import dataclass
from openai import OpenAI

@dataclass
class CollectedData:
    user_input: str
    secteur: str
    company: str
    lien_url: str
    date_heure: str
    contenu_nettoye: str


class CSVManager:
    def __init__(self, csv_path: str):
        self.csv_path = csv_path
        self.init_csv()

    def init_csv(self):
        """Crée le fichier CSV s'il n'existe pas avec les bons en-têtes."""
        if not os.path.exists(self.csv_path):
            with open(self.csv_path, "w", newline="", encoding="utf-8") as f:
                writer = csv.writer(f)
                writer.writerow([
                    "user_input", "secteur", "company",
                    "url", "date_heure", "contenu_nettoye"
                ])

    def save_batch(self, data_list: List[CollectedData]):
        """Ajoute une liste de CollectedData à la fin du CSV."""
        if not data_list:
            return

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
        except Exception as e:
            print(f"⚠️ SectorExtractor error: {e}")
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
        except Exception as e:
            print(f"⚠️ CompanyExtractor error: {e}")
            return "Unknown"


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
        except Exception as e:
            print(f"⚠️ RelevanceFilter error: {e}")
            return 0.0


class WebSearchTool:
    """
    REAL web search using OpenAI's web_search_preview tool via the Responses API.
    Retourne des URLs réelles + contenu résumant les parties pertinentes.
    """

    def __init__(self, client: OpenAI, model_name: str):
        self.client = client
        self.model = model_name

    def search(self, query: str, num_results: int = 5) -> List[Dict[str, Any]]:
        """
        Utilise le tool web_search_preview pour faire une vraie recherche Internet
        et demande au modèle de renvoyer un JSON propre.

        Retourne une liste de dicts :
        [ { "title": "...", "url": "...", "source": "...", "content": "..." }, ... ]
        """
        prompt = f"""
You are a web research assistant.

Search the public internet for the following user query:

\"{query}\"

Then return EXACTLY {num_results} of the MOST relevant web pages as a JSON array
with the following schema:

[
  {{
    "title": "Page title",
    "url": "https://...",
    "source": "domain name only, e.g. crunchbase.com",
    "content": "3 to 8 complete sentences summarizing ONLY the parts relevant to the user query."
  }}
]

Rules:
- Use the web_search_preview tool as needed to browse the real internet.
- The "url" MUST be a real, working URL you actually used.
- "content" MUST be full sentences (no "..." truncation).
- Do NOT add comments, explanations or markdown outside the JSON.
- Output ONLY valid JSON.
"""

        try:
            response = self.client.responses.create(
                model=self.model,
                input=prompt,
                tools=[{"type": "web_search_preview"}],
                max_output_tokens=2048,
            )

            # Certaines versions du SDK ont output_text, sinon on retombe sur output[0].content
            raw_text = getattr(response, "output_text", None)
            if raw_text is None:
                # fallback generique si output_text n'existe pas
                try:
                    # On concatène les morceaux de texte
                    chunks = []
                    for item in response.output:
                        if hasattr(item, "content"):
                            for c in item.content:
                                if getattr(c, "type", "") == "output_text":
                                # c.text est soit str, soit un objet
                                    text_val = getattr(c, "text", "")
                                    if isinstance(text_val, str):
                                        chunks.append(text_val)
                    raw_text = "\n".join(chunks)
                except Exception:
                    raw_text = ""

            if not raw_text:
                print("❌ WebSearchTool: empty model output_text")
                return []

            # Extraire le tableau JSON depuis le texte
            json_match = re.search(r"\[[\s\S]*\]", raw_text)
            if not json_match:
                print("❌ WebSearchTool: no JSON array found in model output")
                # Debug léger
                # print("RAW:", raw_text)
                return []

            results = json.loads(json_match.group())

            if isinstance(results, list):
                return results[:num_results]
            return []

        except Exception as e:
            print("❌ WebSearch error:", e)
            return []
