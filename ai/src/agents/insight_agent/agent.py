# ai/src/agents/insight_agent/agent.py
import os
import logging
from dotenv import load_dotenv
from typing import List, Dict

from langchain_openai import ChatOpenAI
from langchain.agents import create_agent
from langchain.tools import tool
from langchain_tavily import TavilySearch
from langchain_core.messages import AIMessage

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "../../.env"))

log = logging.getLogger("insight_agent")

# =====================================================
# LLM
# =====================================================
def get_llm():
    return ChatOpenAI(
        model="gpt-4o-mini",
        temperature=0.2,
        openai_api_key=os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT"),
    )

# =====================================================
# TAVILY TOOL (COLLECTE)
# =====================================================
@tool
def web_search_tool(query: str) -> Dict:
    """
    Recherche web et retourne des sources structurées.
    """
    tavily = TavilySearch(
        topic="general",
        search_depth="advanced",
        time_range="month",
        include_answer=False,
        include_raw_content=True,
        include_images=False,
    )

    results = tavily.run(query)
    sources = []

    if isinstance(results, list):
        for r in results:
            if not isinstance(r, dict):
                continue
            sources.append({
                "title": r.get("title", ""),
                "url": r.get("url", ""),
                "content": (r.get("content") or "")[:2000],
            })

    return {"query": query, "sources": sources}


# =====================================================
# PROMPTS
# =====================================================
COLLECT_PROMPT = """
Tu es un agent de recherche autonome.

Objectif :
- Collecter des informations web pertinentes.

Règles :
- Tu DOIS utiliser l’outil de recherche web.
- Tu peux effectuer plusieurs recherches.
- Tu ne dois PAS répondre à l’utilisateur.
- Tu dois uniquement collecter et organiser les sources.
"""

FILTER_PROMPT = """
Tu es un analyste.

Question utilisateur :
{question}

Sources web :
{sources}

Tâche :
- Garde uniquement les informations pertinentes pour répondre à la question.
- Ignore le bruit, les répétitions et le hors-sujet.

Sortie :
- Liste de faits pertinents uniquement.
"""

SUMMARY_PROMPT = """
Tu es un expert en synthèse.

Faits :
{facts}

Tâche :
- Résume de manière concise.
- Conserve chiffres, dates, acteurs, tendances.
"""

FINAL_PROMPT = """
Tu es un expert en analyse de marché.

Question :
{question}

Résumé factuel :
{summary}

Tâche :
- Répond clairement et précisément.
- Structure la réponse.
- N’ajoute aucune information externe.
"""

# =====================================================
# AGENT DE COLLECTE
# =====================================================
def run_collection_agent(question: str) -> List[Dict]:
    tavily = TavilySearch(
        topic="general",
        search_depth="advanced",
        time_range="year",
        include_answer=False,
        include_raw_content=True,
        include_images=False,
    )
    result = tavily.run(question)

    sources: List[Dict] = []

    # 🧠 Cas 1 : dict avec clé "results"
    if isinstance(result, dict) and "results" in result:
        raw_results = result["results"]

    # 🧠 Cas 2 : liste directe
    elif isinstance(result, list):
        raw_results = result

    else:
        raw_results = []

    for r in raw_results:
        if not isinstance(r, dict):
            continue

        sources.append({
            "title": r.get("title", ""),
            "url": r.get("url", ""),
            "content": (r.get("content") or "")[:2000],
        })

    return sources


# =====================================================
# PIPELINE COMPLET
# =====================================================
def run_insight_agent(question: str) -> str:
    llm = get_llm()

    # 1️⃣ COLLECTE
    sources = run_collection_agent(question)

    if not sources:
        return "Aucune information pertinente trouvée sur le web."

    # 2️⃣ FILTRAGE
    filtered = llm.invoke(
        FILTER_PROMPT.format(
            question=question,
            sources=sources
        )
    ).content

    # 3️⃣ RÉSUMÉ
    summary = llm.invoke(
        SUMMARY_PROMPT.format(
            facts=filtered
        )
    ).content

    # 4️⃣ SYNTHÈSE FINALE
    final_answer = llm.invoke(
        FINAL_PROMPT.format(
            question=question,
            summary=summary
        )
    ).content

    return final_answer
