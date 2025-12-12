import sys
import os

# Add app directory to path (parent of ai)
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from ai.src.agents.qa_automation.tools.web_scraper_tool import fetch_html_rendered

def test():
    print("Testing fetch_html_rendered...")
    try:
        html = fetch_html_rendered("http://example.com")
        if "ERROR" in html:
            print("FAILED:", html)
        elif len(html) > 0:
            print(f"SUCCESS: Fetched {len(html)} characters.")
            print("Preview:", html[:200])
        else:
            print("FAILED: Empty result")
    except Exception as e:
        print(f"EXCEPTION: {e}")

if __name__ == "__main__":
    test()
