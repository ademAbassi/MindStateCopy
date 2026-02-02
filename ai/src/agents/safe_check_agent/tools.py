import os
import os
TAVILY_API_KEY = os.getenv("TAVILY_API_KEY_INSIGHT_AGENT")
from dotenv import load_dotenv
from langchain_community.tools.tavily_search import TavilySearchResults
from langchain_core.tools import tool

load_dotenv()

@tool
def web_search(query: str):
    """Searches the web for information about Tunisian banking and insurance."""
    search = TavilySearchResults(max_results=5)
    return search.invoke(query)
