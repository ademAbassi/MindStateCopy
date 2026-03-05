# ai/src/agents/scrapper/prompts.py

TENDER_NORMALIZATION_PROMPT = """You are an expert data analyst specializing in Tunisian public procurement (marchés publics).

Given the following raw tender data scraped from the TUNEPS portal, extract and normalize the information into a clean, structured JSON object.

## Raw Tender Data:
```json
{raw_json}
```

## Detail Page Data (may be empty):
```json
{detail_json}
```

## Instructions:
1. **buyer**: Clean the buyer name (Acheteur public). Keep the full official name.
2. **publication_date**: Parse the publication date into ISO format (YYYY-MM-DD). Input may be DD/MM/YYYY or similar.
3. **subject**: Clean the tender subject (Objet A.O). Keep the original language, remove extra whitespace.
4. **submission_deadline**: Parse the submission deadline into ISO format (YYYY-MM-DDTHH:MM:SS). Input may be DD/MM/YYYY HH:MM or similar.
5. **category**: Classify the tender into exactly one of: "Fournitures", "Travaux", "Services", "Études", "Mixte". Infer from the subject.
6. **sector**: Classify into a sector. Examples: "IT", "BTP", "Énergie", "Santé", "Éducation", "Transport", "Agriculture", "Défense", "Télécommunications", "Environnement", "Industrie", "Autre". Infer from the subject and buyer.
7. **region**: Extract the Tunisian region/governorate from the buyer name. Examples: "Tunis", "Ariana", "Ben Arous", "Manouba", "Nabeul", "Zaghouan", "Bizerte", "Béja", "Jendouba", "Le Kef", "Siliana", "Sousse", "Monastir", "Mahdia", "Sfax", "Kairouan", "Kasserine", "Sidi Bouzid", "Gabès", "Médenine", "Tataouine", "Gafsa", "Tozeur", "Kébili", "National". Use "National" if the buyer is a national institution.
8. **estimated_budget**: Extract the budget/montant if mentioned anywhere in the data. Return as a float in TND. If not found, return null.
9. **keywords**: Extract 3-8 relevant keywords from the subject (in the original language).
10. **summary_fr**: Write a concise 1-2 sentence summary in French.
11. **summary_ar**: If the subject is in Arabic, write a concise 1-2 sentence summary in Arabic. Otherwise null.
12. **language**: Detect the primary language of the subject: "fr" for French, "ar" for Arabic.
13. **detail_fields**: Any additional structured fields extracted from the detail page. Return as a flat key-value object. If no detail data, return null.

## Output:
Return ONLY a valid JSON object with these exact keys:
```json
{{
    "buyer": "string",
    "publication_date": "YYYY-MM-DD",
    "subject": "string",
    "submission_deadline": "YYYY-MM-DDTHH:MM:SS",
    "category": "string",
    "sector": "string",
    "region": "string",
    "estimated_budget": null or float,
    "keywords": ["keyword1", "keyword2", ...],
    "summary_fr": "string",
    "summary_ar": "string or null",
    "language": "fr or ar",
    "detail_fields": null or {{}}
}}
```
"""
