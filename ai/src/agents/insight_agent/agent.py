# ai/src/agents/insight_agent/agent.py

import os
import logging
from dotenv import load_dotenv

from langchain_openai import ChatOpenAI
from langchain.tools import tool
from langchain_tavily import TavilySearch
from langchain.agents import create_agent

# =====================================================
# ENV
# =====================================================
load_dotenv(
    dotenv_path=os.path.join(os.path.dirname(__file__), "../../.env")
)

log = logging.getLogger("insight_agent")

# =====================================================
# LLM (TEXTE UNIQUEMENT)
# =====================================================
def get_llm():
    return ChatOpenAI(
        model="gpt-4o-mini",
        temperature=0.2,
        streaming=False,  # important
        openai_api_key=os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT"),
    )

# =====================================================
# TOOL 1 : WEB SEARCH
# =====================================================
@tool
def web_search_tool(query: str) -> str:
    """
        Effectue une recherche web via Tavily et retourne le contenu brut des sources.
    """
    tavily = TavilySearch(
        topic="general",
        search_depth="advanced",
        time_range="year",
        include_answer=False,
        include_raw_content=True,
        include_images=False,
    )

    results = tavily.run(query)

    raw_results = []
    if isinstance(results, dict) and "results" in results:
        raw_results = results["results"]
    elif isinstance(results, list):
        raw_results = results

    texts = []
    for r in raw_results:
        if not isinstance(r, dict):
            continue

        texts.append(
            f"TITRE: {r.get('title','')}\n"
            f"URL: {r.get('url','')}\n"
            f"CONTENU: {(r.get('content') or '')[:1500]}"
        )

    return "\n\n".join(texts)

# =====================================================
# TOOL 2 : FILTRAGE
# =====================================================
@tool
def filter_sources_tool(text: str) -> str:
    """
        Filtre les sources pour ne conserver que les faits pertinents.
    """
    llm = get_llm()

    prompt = f"""
Tu es un analyste.

Texte brut :
{text}

Tâche :
- Supprimer le hors-sujet
- Supprimer le marketing
- Extraire UNIQUEMENT les faits pertinents
"""

    return llm.invoke(prompt).content

# =====================================================
# TOOL 3 : ANALYSE FINALE
# =====================================================
@tool
def final_analysis_tool(text: str) -> str:
    """
       Produit une analyse de marché structurée à partir des faits vérifiés.
    """
    llm = get_llm()

    prompt = f"""
Tu es un expert en analyse de marché.

Faits vérifiés :
{text}

Tâche :
- Répondre clairement à la question utilisateur
- Structurer la réponse
- Inclure chiffres, acteurs, tendances
- Ne rien inventer
"""

    return llm.invoke(prompt).content

# =====================================================
# AGENT PROMPT
# =====================================================
AGENT_SYSTEM_PROMPT = """
Tu es un agent autonome d’analyse de marché.

⚠️ RÈGLE ABSOLUE :
- Le SUJET de l’analyse est EXACTEMENT la question de l’utilisateur.
- Tu n’as PAS le droit de changer de pays, de secteur ou d’industrie.
- Si les sources ne correspondent pas à la question → tu dois le dire explicitement.

WORKFLOW OBLIGATOIRE :
1. Utiliser web_search_tool AVEC la question utilisateur exacte
2. Utiliser filter_sources_tool UNIQUEMENT sur les résultats obtenus
3. Utiliser final_analysis_tool pour répondre à la question utilisateur

INTERDICTIONS :
- Ne jamais répondre sur un autre marché
- Ne jamais répondre sur un autre pays
- Ne jamais inventer
- Ne jamais généraliser

La réponse finale doit traiter UNIQUEMENT la question posée.
"""

# =====================================================
# AGENT FACTORY (create_agent)
# =====================================================
def get_insight_agent():
    llm = get_llm()

    tools = [
        web_search_tool,
        filter_sources_tool,
        final_analysis_tool,
    ]

    return create_agent(
        model=llm,
        tools=tools,
        system_prompt=AGENT_SYSTEM_PROMPT,
    )

# =====================================================
# ENTRY POINT (FIX CRITIQUE)
# =====================================================
def run_insight_agent(question: str) -> str:
    agent_executor = get_insight_agent()

    result = agent_executor.invoke({
        "input": question
    })

    if "output_text" in result:
        return result["output_text"]

    if "final" in result:
        return result["final"]

    if "messages" in result and result["messages"]:
        return result["messages"][-1].content

    raise ValueError(f"Unexpected agent result format: {result}")
