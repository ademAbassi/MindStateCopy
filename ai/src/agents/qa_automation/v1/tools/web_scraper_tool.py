# ai/src/agents/qa_automation/v1/tools/web_scraper_tool.py
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from bs4 import BeautifulSoup
import re

from selenium import webdriver
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import TimeoutException

from ai.src.agents.qa_automation.v1.config import Config
from ai.src.agents.qa_automation.v1.utils.logger import log


class FetchRenderedHTMLInput(BaseModel):
    url: str = Field(..., description="The URL to fetch fully rendered HTML from.")


def clean_dom_for_llm(html: str) -> str:
    """
    Clean HTML DOM to keep only test-relevant elements.
    
    Removes:
    - Scripts, styles, noscript tags
    - Ad containers and tracking pixels
    - Hidden elements (display: none)
    - Unnecessary attributes
    
    Keeps:
    - Forms, inputs, buttons, links
    - Labels and ARIA attributes
    - Test-relevant attributes (id, name, class, type, etc.)
    """
    try:
        soup = BeautifulSoup(html, 'html.parser')
        
        # Remove script and style tags
        for tag in soup.find_all(['script', 'style', 'noscript']):
            tag.decompose()
        
        # Remove ads, tracking, analytics (common class patterns)
        ad_patterns = re.compile(r'ad|advertisement|tracking|analytics|banner|sponsor', re.IGNORECASE)
        for tag in soup.find_all(class_=ad_patterns):
            tag.decompose()
        
        for tag in soup.find_all(id=ad_patterns):
            tag.decompose()
        
        # Remove hidden elements
        for tag in soup.find_all(style=re.compile(r'display:\s*none|visibility:\s*hidden')):
            tag.decompose()
        
        # Remove SVG (usually icons, not interactive)
        for tag in soup.find_all('svg'):
            tag.decompose()
        
        # Keep only test-relevant attributes
        keep_attrs = [
            'id', 'name', 'class', 'type', 'placeholder', 'value', 
            'href', 'action', 'method', 'role', 'aria-label', 
            'aria-labelledby', 'aria-describedby', 'data-testid',
            'for', 'required', 'disabled', 'readonly', 'checked',
            'selected', 'maxlength', 'pattern', 'title'
        ]
        
        for tag in soup.find_all(True):
            # Keep only allowed attributes
            tag.attrs = {k: v for k, v in tag.attrs.items() if k in keep_attrs}
        
        # Get clean HTML
        clean_html = soup.prettify()
        
        log.info(f"[WEB_SCRAPER] DOM cleaned - original: {len(html)} bytes, cleaned: {len(clean_html)} bytes, reduction: {100 - int(len(clean_html)/len(html)*100)}%")
        
        return clean_html
        
    except Exception as e:
        log.error(f"[WEB_SCRAPER] DOM cleaning failed - error: {e}")
        # Return original HTML if cleaning fails
        return html


def fetch_html_rendered(url: str) -> str:
    """
    Fetch fully rendered HTML using Selenium (executes JavaScript).
    
    Steps:
    1. Launch headless Chrome
    2. Navigate to URL and wait for page load
    3. Get fully rendered page source (after JS execution)
    4. Clean DOM to keep only test-relevant elements
    5. Return clean HTML
    
    Args:
        url: URL to fetch
        
    Returns:
        Clean HTML with only test-relevant elements
    """
    driver = None
    try:
        log.info(f"[WEB_SCRAPER] Fetching rendered HTML - url: {url}")
        
        # Create headless Chrome driver
        chrome_options = Config.get_chrome_options()
        service = Config.get_chrome_service()
        driver = webdriver.Chrome(service=service, options=chrome_options)
        
        # Set timeouts
        driver.set_page_load_timeout(60)
        driver.implicitly_wait(30)
        
        # Navigate to URL
        log.debug(f"[WEB_SCRAPER] Navigating to URL - url: {url}")
        driver.get(url)
        
        # Wait for page to be ready (DOMContentLoaded)
        try:
            WebDriverWait(driver, 30).until(
                lambda d: d.execute_script('return document.readyState') == 'complete'
            )
            log.debug("[WEB_SCRAPER] Page loaded completely")
        except TimeoutException:
            log.warning("[WEB_SCRAPER] Page load timeout, proceeding with current state")
        
        # Additional wait for dynamic content (AJAX, React, Vue, etc.)
        import time
        time.sleep(2)
        
        # Get fully rendered HTML
        raw_html = driver.page_source
        log.debug(f"[WEB_SCRAPER] Retrieved {len(raw_html)} bytes of raw HTML")
        
        # Clean DOM for LLM
        clean_html = clean_dom_for_llm(raw_html)
        
        log.info(f"[WEB_SCRAPER] Successfully fetched and cleaned HTML - url: {url}")
        return clean_html
        
    except Exception as e:
        error_msg = f"ERROR fetching HTML with Selenium: {str(e)}"
        log.error(f"[WEB_SCRAPER] Fetch failed - url: {url}, error: {str(e)}")
        return error_msg
        
    finally:
        if driver:
            driver.quit()
            log.debug("[WEB_SCRAPER] Browser closed")


# Tool definition
fetch_rendered_html_tool = StructuredTool(
    name="fetch_rendered_html",
    description="Fetch fully rendered HTML from a URL using Selenium. Executes JavaScript and waits for page load. Returns clean HTML with only test-relevant elements (forms, inputs, buttons, links). Use this to analyze interactive web pages.",
    func=fetch_html_rendered,
    args_schema=FetchRenderedHTMLInput
)
