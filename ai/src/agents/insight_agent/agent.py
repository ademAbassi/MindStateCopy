import os
import logging
from fastapi import HTTPException
from langchain.tools import tool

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

# ---------------- Tools ----------------
@tool
def web_search_tool(query: str) -> str:
    """
    Recherche des informations web pertinentes selon la question utilisateur.
    """
    tavily_api_key = os.getenv("TAVILY_API_KEY")
    if not tavily_api_key:
        raise RuntimeError("TAVILY_API_KEY not set")

    tavily = TavilySearch(max_results=30, topic="general")
    results = tavily.run(query)
    return "\n".join([r["snippet"] for r in results])

@tool
def summarize_and_answer_tool(user_input: str, retrieved_info: str) -> str:
    """
    Génère une synthèse autonome basée sur la question de l'utilisateur
    et les informations récupérées par web_search_tool.
    """
    client = get_openai_client()
    prompt = (
        f"Tu es un assistant de recherche très intelligent.\n"
        f"Question: {user_input}\n"
        f"Informations collectées: {retrieved_info}\n\n"
        f"Fais une synthèse complète et rédige une réponse claire et concise."
    )
    response = client.invoke({"messages": [{"role": "user", "content": prompt}]})
    if isinstance(response, dict) and "messages" in response:
        return "\n".join([msg.content for msg in response["messages"] if isinstance(msg, (HumanMessage, AIMessage))])
    return str(response)

# ---------------- Liste des tools ----------------
tools = [
    web_search_tool,
    summarize_and_answer_tool
]

# ---------------- Agent ----------------
def create_insight_agent():
    """
    Agent autonome capable de faire des recherches web et de répondre de façon synthétique.
    """
    client = get_openai_client()
    agent = create_agent(
        model=client,
        tools=tools,
        system_prompt=(
            "Tu es un assistant autonome de recherche. "
            "Tu décides combien de recherches web effectuer selon la question de l'utilisateur, "
            "tu synthétises les informations et tu rédiges une réponse claire et précise."
        )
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
        response = agent.invoke({
            "messages": [{"role": "user", "content": question}]
        })
        return extract_text_from_agent_output(response)
    except Exception as e:
        log.error(f"Insight agent failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))
