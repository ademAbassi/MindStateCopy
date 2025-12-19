# ai/src/agents/insight_agent/agent.py

import os
import logging
from fastapi import HTTPException
from langchain.tools import tool
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI
from langchain_tavily import TavilySearch
from langchain_core.messages import AIMessage, ToolMessage
from dotenv import load_dotenv

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "../../.env"))

log = logging.getLogger("insight_agent")


# ---------------- OpenAI LLM client ----------------
def get_openai_client():
    api_key = os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT")
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT not set")

    return ChatOpenAI(
        model="gpt-4o-mini",
        temperature=0.2,
        openai_api_key=api_key,
    )


# ---------------- Web Search Tool ----------------
@tool
def web_search_tool(query: str) -> str:
    """
    Recherche web basée sur Tavily.
    """
    tavily_api_key = os.getenv("TAVILY_API_KEY")
    if not tavily_api_key:
        raise RuntimeError("TAVILY_API_KEY not set")

    tavily = TavilySearch(max_results=30, topic="general")
    results = tavily.run(query)

    if isinstance(results, str):
        return results

    if isinstance(results, list):
        parts = []
        for r in results:
            if isinstance(r, dict):
                parts.append(r.get("snippet", ""))
            else:
                parts.append(str(r))
        return "\n".join(parts)

    return str(results)


# ---------------- Summarize Tool ----------------
@tool
def summarize_and_answer_tool(user_input: str, retrieved_info: str) -> str:
    """
    Synthétise la collecte et répond.
    """
    client = get_openai_client()
    prompt = (
        "Tu es un assistant de recherche intelligent.\n\n"
        f"Question utilisateur : {user_input}\n"
        f"Informations collectées :\n{retrieved_info}\n\n"
        "Synthétise et réponds clairement."
    )
    result = client.invoke(prompt)
    return result.content  # Retourne toujours du texte


# ---------------- Liste des outils ----------------
tools = [
    web_search_tool,
    summarize_and_answer_tool
]


# ---------------- Create Agent ----------------
def create_insight_agent():
    """
    Crée un agent autonome capable de faire des recherches web et de synthétiser les réponses.
    """
    client = get_openai_client()
    agent = create_agent(
        model=client,
        tools=tools,
        system_prompt=(
            "Tu es un assistant autonome de recherche. "
            "Tu peux utiliser le web, synthétiser et produire une réponse claire."
        )
    )
    return agent


# ---------------- Run Agent ----------------
def run_insight_agent(question: str) -> str:
    """
    Exécute l'agent pour une question donnée et retourne une réponse texte propre.
    """
    agent = create_insight_agent()

    try:
        # invoke retourne soit une string, soit un objet LangChain
        result = agent.invoke({"input": question})

        # Si c'est déjà une string
        if isinstance(result, str):
            return result

        # Sinon, on essaie d'extraire le contenu de AIMessage ou ToolMessage
        if hasattr(result, "messages"):
            texts = []
            for msg in result.messages:
                if isinstance(msg, (AIMessage, ToolMessage)) and getattr(msg, "content", None):
                    texts.append(msg.content)
            return "\n".join(texts)

        # fallback final
        return str(result)

    except Exception as e:
        log.error(f"Insight agent failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

