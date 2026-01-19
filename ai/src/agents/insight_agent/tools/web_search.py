# ai/src/agents/insight_agent/tools/web_search.py
"""Web search tool for market research."""

from langchain.tools import tool
from langchain_tavily import TavilySearch

from ai.src.agents.insight_agent.agent.llm_client import streaming_llm
from ai.src.agents.insight_agent.agent.prompts import DATA_EXTRACTION_PROMPT
from ai.src.agents.insight_agent.utils.logger import log


@tool
def web_search(query: str) -> str:
    """
    Performs a web search and returns a dense list of numeric facts.
    ALWAYS robust to Tavily return formats.
    """
    log.info(f"Executing web search for query: {query}")
    
    tavily = TavilySearch(
        search_depth="advanced",
        include_raw_content=True,
        max_results=5,
    )

    try:
        response = tavily.invoke({"query": query})
    except Exception as e:
        log.error(f"Web search failed: {e}")
        return f"Search failed: {e}"

    # Normalize Tavily output
    raw_text = ""

    if isinstance(response, str):
        raw_text = response

    elif isinstance(response, dict):
        if "results" in response and isinstance(response["results"], list):
            for res in response["results"]:
                if not isinstance(res, dict):
                    continue
                url = res.get("url", "Unknown URL")
                content = res.get("raw_content") or res.get("content", "")
                raw_text += f"\n--- SOURCE: {url} ---\n{content[:3000]}\n"
        elif "content" in response:
            raw_text = response["content"]

    elif isinstance(response, list):
        for res in response:
            if isinstance(res, dict):
                url = res.get("url", "Unknown URL")
                content = res.get("raw_content") or res.get("content", "")
                raw_text += f"\n--- SOURCE: {url} ---\n{content[:4000]}\n"

    if not raw_text.strip():
        log.warning("No usable web content found")
        return "No usable web content found."

    # LLM extraction (numeric facts only)
    extraction_prompt = DATA_EXTRACTION_PROMPT.format(query=query, web_data=raw_text)
    
    log.debug(f"Extracting data from {len(raw_text)} characters of web content")
    return streaming_llm.invoke(extraction_prompt).content
