import os
import logging
from fastapi import HTTPException

from langchain.agents import create_agent
from langchain_openai import ChatOpenAI
from langchain_tavily import TavilySearch
from langchain_core.messages import HumanMessage, AIMessage
from dotenv import load_dotenv

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "../../.env"))

log = logging.getLogger("insight_agent")

# ---------------- OpenAI client ----------------
def get_openai_client():
    api_key = os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT")
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT not set")
    return ChatOpenAI(
        model="gpt-4o-mini",
        temperature=0.2,
        openai_api_key=api_key,
    )

# ---------------- Tavily Search ----------------
def create_tavily_search_tool():
    tavily_api_key = os.getenv("TAVILY_API_KEY")
    if not tavily_api_key:
        raise RuntimeError("TAVILY_API_KEY not set")

    return TavilySearch(
        max_results=30,
        topic="general"
    )

# ---------------- Agent ----------------
def create_insight_agent():
    """
    Crée un agent autonome avec create_agent().
    L'agent peut utiliser TavilySearch directement pour récupérer des infos web.
    """
    tavily_search = create_tavily_search_tool()
    agent = create_agent(
        model=get_openai_client(),
        tools=[tavily_search],
        system_prompt=(
            "Tu es un assistant de recherche très intelligent. "
            "Utilise l'outil de recherche web pour obtenir des informations récentes et fiables, "
            "et rédige une réponse concise, claire et correcte."
        ),
    )
    return agent

# ---------------- Serialize output ----------------
def extract_text_from_agent_output(output):
    """
    Transforme la réponse de l'agent en texte simple pour stockage JSON.
    """
    if isinstance(output, dict) and "messages" in output:
        texts = []
        for msg in output["messages"]:
            if isinstance(msg, (HumanMessage, AIMessage)):
                texts.append(msg.content)
            else:
                texts.append(str(msg))
        return "\n".join(texts)
    return str(output)

# ---------------- Run ----------------
def run_insight_agent(question: str) -> str:
    agent = create_insight_agent()
    try:
        # invoke est synchrone
        response = agent.invoke({
            "messages": [{"role": "user", "content": question}]
        })
        # Transforme en texte simple avant de retourner
        return extract_text_from_agent_output(response)
    except Exception as e:
        log.error(f"Insight agent failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))
