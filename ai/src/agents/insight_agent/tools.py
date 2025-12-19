
import csv
import os
import re
import json
import requests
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


# ============================================================================
# CSV Manager
# ============================================================================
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


# ============================================================================
# Cleaning
# ============================================================================
class DataCleaner:

    @staticmethod
    def clean_text(text: str) -> str:
        if not text:
            return ""
        text = re.sub(r"\s+", " ", text)
        text = re.sub(r'[\x00-\x1f\x7f-\x9f]', "", text)
        text = text.replace('"', "'").replace("\n", " ").replace("\r", "")
        return text.strip()


# ============================================================================
# Sector Extractor
# ============================================================================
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


# ============================================================================
# Company Extractor
# ============================================================================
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


# ============================================================================
# Relevance filter
# ============================================================================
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


# ============================================================================
# Web search (LLM-based) + URL filter (intelligent) + full sentences
# ============================================================================
class WebSearchTool:
    """
    REAL web search using OpenAI's built-in Internet access.
    Returns real URLs and real web content.
    """

    def __init__(self, client: OpenAI, model_name: str):
        self.client = client
        self.model = model_name

    def search(self, query: str, num_results: int = 5):
        try:
            response = self.client.responses.create(
                model=self.model,
                input=query,
                internet_endpoint="web",   # <-- REAL web search
                max_output_tokens=2048
            )

            results = []

            # Browse through structured output
            for item in response.output[0].content:
                if item.type == "web_result":

                    results.append({
                        "title": item.web_result.title,
                        "url": item.web_result.url,
                        "source": item.web_result.source,
                        "content": item.web_result.excerpt
                    })

            # return N results max
            return results[:num_results]

        except Exception as e:
            print("❌ WebSearch error:", e)
            return []
