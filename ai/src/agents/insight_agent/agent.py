# ai/src/agents/insight_agent/agent.py

import os
import re
import asyncio
import logging
from fastapi import HTTPException
from openai import OpenAI
from .prompt import SYSTEM_PROMPT

log = logging.getLogger("insight_agent")

# ---------------- Utility functions ----------------

def get_openai_client() -> OpenAI:
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY not set")
    return OpenAI(api_key=api_key)


def clean_markdown(text: str) -> str:
    text = text.strip()
    text = re.sub(r"\r\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    text = re.sub(r"\n?-{3,}\n?", "\n", text)
    text = re.sub(
        r"(Si vous souhaitez.*$|N’hésitez pas.*$|N'hésite pas.*$)",
        "",
        text,
        flags=re.IGNORECASE | re.DOTALL,
    )
    text = re.sub(r"\n-(\S)", r"\n- \1", text)
    text = re.sub(r"^###\s*", "## ", text, flags=re.MULTILINE)
    return text.strip()


# ---------------- Tool functions ----------------

async def web_search_tool(query: str) -> str:
    client = get_openai_client()
    try:
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": f"Web search: {query}"}],
            plugins=["web-search-preview"],
            temperature=0.0,
            max_tokens=500
        )
        return clean_markdown(response.choices[0].message.content)
    except Exception as e:
        log.error(f"Web search failed: {e}")
        return "No web results available."


async def market_analysis_tool(query: str) -> str:
    client = get_openai_client()
    prompt = f"Analyse les tendances du marché et opportunités pour : {query}"
    try:
        response = client.chat.completions.create(
            model="gpt-4.1-mini",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.2,
            max_tokens=800
        )
        return clean_markdown(response.choices[0].message.content)
    except Exception as e:
        log.error(f"Market analysis failed: {e}")
        return "Market analysis failed."


async def competitor_analysis_tool(query: str) -> str:
    client = get_openai_client()
    prompt = f"Analyse les concurrents pour : {query}, résume leurs forces et faiblesses"
    try:
        response = client.chat.completions.create(
            model="gpt-4.1-mini",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.2,
            max_tokens=800
        )
        return clean_markdown(response.choices[0].message.content)
    except Exception as e:
        log.error(f"Competitor analysis failed: {e}")
        return "Competitor analysis failed."


# ---------------- Main autonomous agent ----------------

async def run_insight_agent(question: str) -> str:
    """
    Décide quel outil utiliser selon la question et retourne la réponse.
    """

    client = get_openai_client()

    # 1️⃣ Détecter dynamiquement le type de tâche
    try:
        detection_prompt = f"""
        Détermine le type de requête : WEB, MARCHE, CONCURRENT ou DIRECT.
        Répond uniquement avec un mot clé.
        Question : {question}
        """
        detection_resp = client.chat.completions.create(
            model="gpt-4.1-mini",
            messages=[{"role": "user", "content": detection_prompt}],
            temperature=0
        )
        task_type = detection_resp.choices[0].message.content.strip().upper()
    except Exception as e:
        log.error(f"Task detection failed: {e}")
        task_type = "DIRECT"

    log.info(f"Detected task type: {task_type}")

    # 2️⃣ Appeler le tool correspondant
    if task_type == "WEB":
        answer = await web_search_tool(question)
    elif task_type == "MARCHE":
        answer = await market_analysis_tool(question)
    elif task_type == "CONCURRENT":
        answer = await competitor_analysis_tool(question)
    else:
        # fallback direct LLM answer
        def call_llm():
            try:
                response = client.chat.completions.create(
                    model="gpt-4.1-mini",
                    messages=[
                        {"role": "system", "content": SYSTEM_PROMPT},
                        {"role": "user", "content": question},
                    ],
                    temperature=0.2,
                    max_tokens=1000
                )
                return clean_markdown(response.choices[0].message.content)
            except Exception as e:
                log.error(f"Direct LLM failed: {e}")
                raise HTTPException(status_code=500, detail=str(e))

        answer = await asyncio.to_thread(call_llm)

    log.info("Insight agent response received")
    return answer
