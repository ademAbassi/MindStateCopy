#ai/src/agents/qa_automation/tools/web_scraper_tool.py
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
import requests
from selenium import webdriver
from selenium.webdriver.chrome.options import Options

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
    """Fetch JS-rendered HTML by running Chromium in headless mode."""
    log.info(f"Fetching rendered HTML from {url} (launching Chrome headless)...")
    try:
        chrome_opts = Options()
        chrome_opts.add_argument("--headless")
        chrome_opts.add_argument("--no-sandbox")
        chrome_opts.add_argument("--disable-dev-shm-usage")

        driver = webdriver.Chrome(options=chrome_opts)
        driver.get(url)
        html = driver.page_source
        driver.quit()
        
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
    description="Fetch fully rendered HTML using headless Chrome",
    func=fetch_html_rendered,
    args_schema=FetchRenderedHTMLInput
)
