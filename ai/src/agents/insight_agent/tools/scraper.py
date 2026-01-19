# ai/src/agents/insight_agent/tools/scraper.py
"""Web scraping and Altair gallery tools."""

import requests
from bs4 import BeautifulSoup
from langchain.tools import tool

from ai.src.agents.insight_agent.utils.logger import log


@tool
def list_altair_examples() -> str:
    """Lists all available Altair chart examples from the gallery."""
    url = "https://altair-viz.github.io/gallery/index.html"
    log.info(f"Fetching Altair examples from {url}")
    
    try:
        response = requests.get(url, timeout=10)
        response.raise_for_status()
        soup = BeautifulSoup(response.text, 'html.parser')

        examples = []
        sections = soup.find_all(['h2', 'h3'])
        for section in sections:
            section_name = section.get_text().strip()
            links = []
            sibling = section.find_next_sibling()
            if sibling:
                for a in sibling.find_all('a', href=True):
                    if 'html' in a['href'] and not a['href'].startswith('#'):
                        full_url = requests.compat.urljoin(url, a['href'])
                        links.append(f"{a.get_text().strip()}: {full_url}")
            if links:
                examples.append(f"### {section_name}\n" + "\n".join(links))

        log.debug(f"Found {len(examples)} example sections")
        return "\n\n".join(examples)
    except Exception as e:
        log.error(f"Error listing Altair examples: {e}")
        return f"Error listing examples: {str(e)}"


@tool
def get_altair_chart_code(url: str) -> str:
    """Extracts the Python code for a specific Altair chart from its gallery page URL."""
    log.info(f"Extracting Altair chart code from {url}")
    
    try:
        response = requests.get(url, timeout=10)
        response.raise_for_status()
        soup = BeautifulSoup(response.text, 'html.parser')

        code_blocks = soup.find_all('div', class_='highlight-python')
        if not code_blocks:
            code_blocks = soup.find_all('pre')

        if not code_blocks:
            log.warning(f"No code blocks found on {url}")
            return "No code blocks found on this page."

        code = code_blocks[0].get_text()
        log.debug(f"Extracted {len(code)} characters of code")
        return code.strip()
    except Exception as e:
        log.error(f"Error extracting code from {url}: {e}")
        return f"Error extracting code from {url}: {str(e)}"


@tool
def scrape_website(url: str) -> str:
    """General purpose tool to scrape a website and return its text content."""
    log.info(f"Scraping website: {url}")
    
    try:
        response = requests.get(url, timeout=10)
        response.raise_for_status()
        soup = BeautifulSoup(response.text, 'html.parser')
        
        for script_or_style in soup(["script", "style"]):
            script_or_style.decompose()
        
        text = soup.get_text(separator=' ')
        lines = (line.strip() for line in text.splitlines())
        chunks = (phrase.strip() for line in lines for phrase in line.split("  "))
        result = '\n'.join(chunk for chunk in chunks if chunk)[:4000]
        
        log.debug(f"Scraped {len(result)} characters from {url}")
        return result
    except Exception as e:
        log.error(f"Error scraping {url}: {e}")
        return f"Error scraping {url}: {str(e)}"
