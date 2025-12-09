import requests
from langchain_core.tools import Tool


def fetch_html(url: str) -> str:
    """Fetch raw HTML source from a webpage."""
    response = requests.get(url, timeout=10)
    response.raise_for_status()
    return response.text


fetch_html_tool = Tool(
    name="fetch_html",
    description="Fetch HTML from a webpage. Args: { 'url': 'https://...' }",
    func=lambda args: fetch_html(**args),
)
