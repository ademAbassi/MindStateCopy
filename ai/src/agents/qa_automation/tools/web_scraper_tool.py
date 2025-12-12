#ai/src/agents/qa_automation/tools/web_scraper_tool.py
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
import requests
from bs4 import BeautifulSoup

from ai.src.agents.qa_automation.utils.logger import log


class FetchHTMLInput(BaseModel):
    url: str = Field(..., description="The URL to fetch static HTML from.")


class FetchRenderedHTMLInput(BaseModel):
    url: str = Field(..., description="The URL to fetch fully rendered HTML from.")



def fetch_html_static(url: str):
    """Fetch raw static HTML (no JS execution)."""
    try:
        response = requests.get(url, timeout=10)
        return response.text
    except Exception as e:
        return f"ERROR: {str(e)}"


def fetch_html_rendered(url: str):
    """
    Fetch HTML using requests and BeautifulSoup (Lightweight Alternative).
    
    NOTE: This does NOT execute JavaScript. It mimics a browser request headers 
    to get the best possible static content.
    """
    log.info(f"Fetching HTML from {url} (using requests+bs4)...")
    try:
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
        }
        response = requests.get(url, headers=headers, timeout=15)
        response.raise_for_status()
        
        soup = BeautifulSoup(response.text, "html.parser")
        
        # We return the prettified HTML or just the string. 
        # Using str(soup) is closer to page_source but cleaned up.
        html = str(soup)
        
        log.info(f"Successfully fetched {len(html)} bytes. Returning HTML to agent.")
        return html
    except Exception as e:
        return f"ERROR: {str(e)}"


fetch_html_tool = StructuredTool(
    name="fetch_html",
    description="Fetch static HTML from a URL",
    func=fetch_html_static,
    args_schema=FetchHTMLInput
)

fetch_rendered_html_tool = StructuredTool(
    name="fetch_rendered_html",
    description="Fetch HTML pretending to be a browser (static)",
    func=fetch_html_rendered,
    args_schema=FetchRenderedHTMLInput
)
