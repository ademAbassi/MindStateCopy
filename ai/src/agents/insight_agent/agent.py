# ai/src/agents/insight_agent/agent.py

import os
import logging
from fastapi import HTTPException

from langchain.chat_models.openai import ChatOpenAI
from langchain.agents import create_agent, Tool
from langchain.prompts import ChatPromptTemplate
from langchain_tavily.web_search import TavilySearch  # pour Tavily

log = logging.getLogger("insight_agent")

# ---------------- OpenAI client ----------------

def get_openai_client():
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY not set")
    return ChatOpenAI(model_name="gpt-4o-mini", temperature=0.2, openai_api_key=api_key)

# ---------------- Tools ----------------

async def web_search_tool(query: str) -> str:
    """Recherche approfondie sur le web via Tavily."""
    try:
        tavily = TavilySearch(api_key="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")
        results = await tavily.run(query)
        return results
    except Exception as e:
        log.error(f"Web search failed: {e}")
        return "No web results available."

# ---------------- Création de l'agent autonome ----------------

def create_insight_agent():
    """
    Crée un agent LangChain autonome.
    L'agent décide combien de recherches effectuer et reformule
    la réponse de manière concise et correcte.
    """
    tools = [
        Tool(
            name="WEB_SEARCH",
            func=web_search_tool,
            description="Recherche web approfondie pour collecter des informations pertinentes."
        )
    ]

    agent_prompt = ChatPromptTemplate.from_template(
        """
        Tu es un assistant autonome très intelligent.
        - Ton objectif est de répondre à la question de l'utilisateur.
        - Tu peux effectuer plusieurs recherches web si nécessaire.
        - Après avoir collecté les informations, rédige une réponse concise, claire et correcte.
        - Reformule les informations pour que la réponse soit facile à comprendre et synthétique.
        """
    )

    agent = create_agent(
        tools=tools,
        llm=get_openai_client(),
        prompt=agent_prompt
    )
    return agent

# ---------------- Fonction principale ----------------

async def run_insight_agent(question: str) -> str:
    """Exécute l'agent autonome et renvoie la réponse synthétisée."""
    agent = create_insight_agent()
    try:
        response = await agent.arun(question)
        return response
    except Exception as e:
        log.error(f"Insight agent failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))
