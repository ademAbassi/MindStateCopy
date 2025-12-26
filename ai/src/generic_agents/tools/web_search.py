# ai/src/generic_agents/tools/web_search.py
import os
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from tavily import TavilyClient

from ..utils.logger import log


class WebSearchInput(BaseModel):
    """ Input schema for web search tool """
    query: str = Field(
        description="Search query to find current, up-to-date information from the web."
    )
    search_depth: str = Field(
        default="basic",
        description="Search depth: 'basic' for quick results or 'advanced' for comprehensive search."
    )


def web_search_func(query: str, search_depth: str = "basic") -> str:
    """ Perform a web search using Tavily API """
    log.info(f"[WEB_SEARCH] Starting search - Query: '{query}', Depth: {search_depth}")
    
    try:
        # Get API key from environment
        api_key = os.getenv("TAVILY_API_KEY")
        if not api_key:
            log.info("[WEB_SEARCH] TAVILY_API_KEY not configured")
            return "Error: TAVILY_API_KEY not configured in environment variables."
        
        # Initialize Tavily client
        client = TavilyClient(api_key)
        
        # Perform search
        response = client.search(
            query=query,
            search_depth=search_depth,
            max_results=5  # Limit to top 5 results
        )
        
        # Format results
        if not response or "results" not in response:
            log.info(f"[WEB_SEARCH] No results found for query: '{query}'")
            return f"No results found for: {query}"
        
        results = response["results"]
        if not results:
            log.info(f"[WEB_SEARCH] Empty results for query: '{query}'")
            return f"No results found for: {query}"
        
        log.info(f"[WEB_SEARCH] Found {len(results)} results for query: '{query}'")
        
        # Build formatted output
        output_parts = [f"Search results for '{query}':\n"]
        
        for idx, result in enumerate(results, 1):
            title = result.get("title", "Untitled")
            url = result.get("url", "")
            content = result.get("content", "No description available")
            
            output_parts.append(f"\n{idx}. **{title}**")
            output_parts.append(f"   URL: {url}")
            output_parts.append(f"   {content[:300]}...")  # Truncate long content

        log.info(f"[WEB_SEARCH] Successfully completed search for: '{query}'")
        return "\n".join(output_parts)
        
    except Exception as e:
        log.info(f"[WEB_SEARCH] Search failed for query '{query}': {str(e)}")
        return f"Web search failed: {str(e)}"


# Create the LangChain tool
web_search_tool = StructuredTool.from_function(
    name="web_search",
    description=(
        "Search the web for current, up-to-date information. "
        "Use this tool when you need to find recent news, facts, data, "
        "or information that may have changed since your knowledge cutoff. "
        "Returns formatted search results with titles, URLs, and content snippets."
    ),
    func=web_search_func,
    args_schema=WebSearchInput,
)
