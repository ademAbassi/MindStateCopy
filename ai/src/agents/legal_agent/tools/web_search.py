# ai/src/agents/legal_agent/tools/web_search.py
import os

from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from openai import OpenAI

from ..utils.logger import log


client = OpenAI(api_key=os.getenv("OPENAI_API_KEY_LEGAL_AGENT"))


class WebSearchInput(BaseModel):
    query: str = Field(description="Search query to retrieve up-to-date web information.")


def web_search_func(query: str) -> str:
    """
    Uses OpenAI's Responses API with the native web_search tool
    and returns a text summary of the results.
    """
    try:
        log.info(f"[WEB_SEARCH_TOOL] Performing web search: {query}")

        response = client.responses.create(
            model="gpt-4.1-mini",
            tools=[{"type": "web_search"}],
            input=query,
        )

        # Extract direct textual output
        result = response.output_text
        log.info(f"[WEB_SEARCH_TOOL] Web search completed successfully")

        return result

    except Exception as e:
        log.exception(f"[WEB_SEARCH_TOOL] Web search failed: {e}")
        return f"Web search failed: {str(e)}"


web_search_tool = StructuredTool.from_function(
    name="web_search",
    description="Perform a real-time web search to find up-to-date legal information, regulations, and requirements in Tunisia.",
    func=web_search_func,
    args_schema=WebSearchInput,
)
