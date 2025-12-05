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

    def __init__(self, api_key: str, model_name: str, num_results: int):
        self.client = OpenAI(api_key=api_key)
        self.model = model_name

        self.cleaner = DataCleaner()
        self.relevance = RelevanceFilter(self.client, model_name)
        self.web = WebSearchTool(self.client, model_name)

        self.sector = SectorExtractor(self.client, model_name)
        self.company = CompanyExtractor(self.client, model_name)

        self.num_results = num_results

    # ----------------------------------------------------------------------
    # Detect FR / EN
    # ----------------------------------------------------------------------
    def detect_lang(self, text: str):
        prompt = f"""
Detect language of this text:

{text}

Reply ONLY JSON:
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

    # ----------------------------------------------------------------------
    # Intent detection
    # ----------------------------------------------------------------------
    def classify(self, text: str):
        prompt = f"""
Classify user intent for:

{text}

Reply JSON ONLY:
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

    # ----------------------------------------------------------------------
    # Synthesis generator
    # ----------------------------------------------------------------------
    def generate_final_answer(self, lang: str, user_input: str, cleaned_data: list):
        merged_content = "\n\n".join([d.contenu_nettoye for d in cleaned_data])

        prompt = f"""
You are an expert summarizer.

USER LANGUAGE = {lang}
USER QUERY = "{user_input}"

Here is all extracted content:

--- START RAW DATA ---
{merged_content}
--- END RAW DATA ---

TASK:
1. Identify ALL unique facts, remove duplicates.
2. Merge EVERYTHING into a single coherent synthesis.
3. Produce 3 to 5 paragraphs, fluid and natural.
4. NO bullet points, NO lists.
5. Avoid repetition, avoid restating the same company twice.
6. Write ONLY in the user's language.
7. Tone: professional, clean, informative.

Output ONLY the final text.
"""

        try:
            r = self.client.chat.completions.create(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.4
            )
            return r.choices[0].message.content.strip()

        except Exception as e:
            return f"❌ Error during synthesis generation: {e}"

    # ----------------------------------------------------------------------
    # Main pipeline
    # ----------------------------------------------------------------------
    def run(self, user_input: str):

        # Detect language
        lang = self.detect_lang(user_input)

        # Detect intent
        intent = self.classify(user_input)

        # Greetings
        if intent == "greeting":
            return (
                "👋 Bonjour ! Comment puis-je vous aider ?"
                if lang == "fr"
                else "👋 Hello! How can I help you?"
            )

        # Unsupported
        if intent != "collect":
            return (
                "❌ Je ne peux traiter que les requêtes d’analyse et de recherche."
                if lang == "fr"
                else "❌ I only support analysis and data-collection queries."
            )

        # Metadata extraction
        secteur = self.sector.extract(user_input)
        company = self.company.extract(user_input)

        # Web search
        results = self.web.search(user_input, self.num_results)

        # 🔎 DEBUG : log des liens utilisés
        logger.info("Liens bruts utilisés pour la requête %r :", user_input)
        if not results:
            logger.info("  (aucun résultat)")
        else:
            for r in results:
                url = r.get("url")
                if url:
                    logger.info("  - %s", url)

        cleaned = []
        for item in results:
            content = self.cleaner.clean_text(item["content"])
            score = self.relevance.score(user_input, content)

            if score >= 0.4:  # keep moderately relevant results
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

        # If no data
        if not cleaned:
            return (
                "❌ Aucune donnée pertinente trouvée."
                if lang == "fr"
                else "❌ No relevant data found."
            )

        # Coherent final synthesis
        synthesis = self.generate_final_answer(lang, user_input, cleaned)

        return synthesis
