#ai/src/agents/qa_automation/tools/web_scraper_tool.py
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
import requests
from selenium import webdriver
from selenium.webdriver.chrome.options import Options


# ------------------------------------------------------
# INPUT MODELS
# ------------------------------------------------------

class FetchHTMLInput(BaseModel):
    url: str = Field(..., description="The URL to fetch static HTML from.")


class FetchRenderedHTMLInput(BaseModel):
    url: str = Field(..., description="The URL to fetch fully rendered HTML from.")


# ------------------------------------------------------
# TOOL LOGIC
# ------------------------------------------------------

def fetch_html_static(url: str):
    """Fetch raw static HTML (no JS execution)."""
    print(f"📥 Fetching HTML from {url}...")
    try:
        response = requests.get(url, timeout=10)
        print(f"✅ HTML fetched ({len(response.text)} bytes)")
        return response.text
    except Exception as e:
        return f"ERROR: {str(e)}"


def fetch_html_rendered(url: str):
    """Fetch JS-rendered HTML by running Chromium in headless mode."""
    print(f"🌐 Fetching rendered HTML from {url} (launching Chrome headless)...")
    try:
        chrome_opts = Options()
        chrome_opts.add_argument("--headless")
        chrome_opts.add_argument("--no-sandbox")
        chrome_opts.add_argument("--disable-dev-shm-usage")

        driver = webdriver.Chrome(options=chrome_opts)
        driver.get(url)
        html = driver.page_source
        driver.quit()
        
        print(f"✅ Rendered HTML fetched ({len(html)} bytes)")
        return html
    except Exception as e:
        return f"ERROR: {str(e)}"


# ------------------------------------------------------
# STRUCTURED TOOLS
# ------------------------------------------------------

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
