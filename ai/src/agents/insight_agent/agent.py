import json
import logging
from datetime import datetime
from openai import OpenAI

from ai.src.agents.insight_agent.tools import (
    DataCleaner, RelevanceFilter, WebSearchTool,
    CollectedData, SectorExtractor, CompanyExtractor
)

logger = logging.getLogger(__name__)


class DataCollectionAgent:

    def __init__(self, api_key: str, model_name: str):
        self.client = OpenAI(api_key=api_key)
        self.model = model_name

        self.cleaner = DataCleaner()
        self.relevance = RelevanceFilter(self.client, model_name)
        self.web = WebSearchTool(self.client, model_name)

        self.sector = SectorExtractor(self.client, model_name)
        self.company = CompanyExtractor(self.client, model_name)

    def detect_lang(self, text: str):
        prompt = f"""
Detect language:

{text}

Reply JSON:
{{"lang":"fr"|"en"}}
"""
        try:
            r = self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0
            )
            return json.loads(r.choices[0].message.content)["lang"]
        except Exception:
            return "en"

    def classify(self, text: str):
        prompt = f"""
Classify user intent:

{text}

Reply JSON:
{{"intent":"collect"|"greeting"|"unknown"}}
"""
        try:
            r = self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0
            )
            return json.loads(r.choices[0].message.content)["intent"]
        except Exception:
            return "unknown"

    def generate_final_answer(self, lang: str, user_input: str, cleaned_data: list):
        merged_content = "\n\n".join([d.contenu_nettoye for d in cleaned_data])

        prompt = f"""
You are an expert summarizer.

LANGUAGE = {lang}
QUERY = "{user_input}"

RAW DATA:
{merged_content}

TASK:
- Extract unique facts
- Merge
- Remove duplicates
- Produce 3–5 natural paragraphs
- No bullet points
- Write ONLY in the user's language
"""
        try:
            r = self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.4
            )
            return r.choices[0].message.content.strip()

        except Exception as e:
            return f"❌ Error during synthesis: {e}"

    def run(self, user_input: str):

        lang = self.detect_lang(user_input)
        intent = self.classify(user_input)

        if intent == "greeting":
            return "👋 Bonjour ! Comment puis-je vous aider ?" if lang == "fr" else "👋 Hello! How can I help you?"

        if intent != "collect":
            return (
                "❌ Je ne peux traiter que les requêtes d’analyse."
                if lang == "fr"
                else "❌ I only support analysis queries."
            )

        secteur = self.sector.extract(user_input)
        company = self.company.extract(user_input)

        # 🔥 SEARCH WITHOUT LIMITS
        results = self.web.search(user_input)

        cleaned = []
        for item in results:
            content = self.cleaner.clean_text(item["content"])
            score = self.relevance.score(user_input, content)

            if score >= 0.4:
                cleaned.append(
                    CollectedData(
                        user_input=user_input,
                        secteur=secteur,
                        company=company,
                        lien_url=item["url"],
                        date_heure=datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                        contenu_nettoye=content,
                    )
                )

        if not cleaned:
            return "❌ Aucune donnée pertinente trouvée." if lang == "fr" else "❌ No relevant data found."

        return self.generate_final_answer(lang, user_input, cleaned)
