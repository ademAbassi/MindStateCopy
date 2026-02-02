# ai/src/agents/insight_agent/tools/charts.py
import os
import io
import json
import base64
import webbrowser
import altair as alt
import pandas as pd
import matplotlib
matplotlib.use('Agg')  # Use non-interactive backend
import matplotlib.pyplot as plt

from dotenv import load_dotenv
from langchain.tools import tool
from ..agent.prompts import MARKET_NAME_PROMPT,STRUCTURED_EXTRACTION_PROMPT
from ..utils.logger import log
from ai.src.utils.signed_urls import sign_url
from ..agent.llm_client import tools_llm
from langchain_tavily import TavilySearch
from ..services.chart_generator import ChartGenerator

load_dotenv()
import os
TAVILY_API_KEY = os.getenv("TAVILY_API_KEY_INSIGHT_AGENT")


# Base URL from environment
BASE_URL = os.getenv("BASE_URL")


@tool
def show_graphics(user_query: str) -> str:
    """
    Automated deep research and multiple graphics generation for a topic.
    Use this when the user asks for "graphics", "charts", "visualizations" in plural,
    or general visual insights about a market/topic.
    """


    log.info(f"[REPORT_TOOL] Generating multiple graphics for: {user_query}")

    # 0. CLEAR PREVIOUS CHARTS (to avoid mix-up in gallery)
    from ..services.conversation_service import clear_conversation_charts
    from ..tools.report import _CURRENT_DB_SESSION, _CURRENT_CONVERSATION_ID
    if _CURRENT_DB_SESSION:
        clear_conversation_charts(_CURRENT_CONVERSATION_ID, _CURRENT_DB_SESSION)

    # 1. MARKET CONTEXT
    market_prompt = MARKET_NAME_PROMPT.format(user_query=user_query)
    market_name = tools_llm.invoke(market_prompt).content.strip()

    # 2. SEARCH & DISCOVERY (Abridged research for speed)
    tavily = TavilySearch(
        api_key=TAVILY_API_KEY,
        search_depth="advanced",
        include_raw_content=True,
        max_results=15)
    raw_texts = []

    # 3 specialized queries for rapid data gathering
    queries = [
        f"{user_query} market share and funding stats 2024",
        f"{user_query} competitors revenue valuation",
        f"{user_query} regional growth and timeline data"
    ]

    for q in queries:
        try:
            result = tavily.invoke({"query": q})
            if isinstance(result, dict) and "results" in result:
                for res in result["results"]:
                    if res.get("raw_content"):
                        raw_texts.append(res['raw_content'][:2000])
        except Exception:
            continue

    web_corpus = "\n\n".join(raw_texts)[:40000]
    if not web_corpus.strip():
        return f"❌ No data found to generate graphics for '{user_query}'"

    # 3. STRUCTURED DATA EXTRACTION
    extraction_prompt = STRUCTURED_EXTRACTION_PROMPT.format(web_corpus=web_corpus)
    try:
        content = tools_llm.invoke(extraction_prompt).content.strip()
        start_idx = content.find('{')
        end_idx = content.rfind('}') + 1
        json_str = content[start_idx:end_idx]
        extracted = json.loads(json_str)
    except Exception as e:
        log.error(f"[REPORT_TOOL] Graphics extraction failed: {e}")
        return "❌ Failed to extract enough data for visualization."

    # 4. GENERATE ALL APPLICABLE CHARTS
    chart_files = ChartGenerator.generate_all_charts(extracted)

    if not chart_files:
        return f"⚠️ Researched '{user_query}' but couldn't find enough numeric data to build charts."

    # 5. SAVE TO DATABASE
    from ..services.conversation_service import save_chart
    from ..tools.report import _CURRENT_DB_SESSION

    if _CURRENT_DB_SESSION:
        for title, b64_img, insight in chart_files:
            # save_chart handles duplicate prevention if needed, but here we want to save all unique ones
            save_chart(_CURRENT_CONVERSATION_ID, b64_img, 'image', _CURRENT_DB_SESSION, title=title)
            log.debug(f"[REPORT_TOOL] Saved chart to gallery: {title}")
    else:
        log.warning("[REPORT_TOOL] No DB session to save multiple graphics")

    # 5. RETURN GALLERY LINK
    if _CURRENT_CONVERSATION_ID:
        gallery_url = sign_url(
            f"{BASE_URL}/ai/insight/generated_chart.html",
            _CURRENT_CONVERSATION_ID
        )

        try:
            webbrowser.open(gallery_url)
        except Exception:
            pass

        return f"✅ **Successfully generated {len(chart_files)} graphics!**\n\n[View Visualizations Gallery]({gallery_url})"

    return f"✅ Generated {len(chart_files)} graphics, but gallery link is unavailable without session."


def _save_chart_html_to_db(html_content: str, title: str = "Interactive Chart"):
    """Save interactive chart HTML to database using current context."""
    from ..tools.report import _CURRENT_CONVERSATION_ID, _CURRENT_DB_SESSION

    if not _CURRENT_CONVERSATION_ID or not _CURRENT_DB_SESSION:
        log.warning("[CHARTS_TOOL] No context for DB save")
        return False

    try:
        from ..services.conversation_service import save_chart
        save_chart(_CURRENT_CONVERSATION_ID, html_content, 'html', _CURRENT_DB_SESSION, title=title)
        log.info(f"[CHARTS_TOOL] Chart HTML saved to DB - conversation_id: {_CURRENT_CONVERSATION_ID}")
        return True
    except Exception as e:
        log.error(f"[CHARTS_TOOL] Failed to save chart HTML to DB: {e}")
        return False


def _save_chart_image_to_db(base64_content: str, title: str = "Static Chart"):
    """Save static chart image (base64) to database using current context."""
    from ..tools.report import _CURRENT_CONVERSATION_ID, _CURRENT_DB_SESSION

    if not _CURRENT_CONVERSATION_ID or not _CURRENT_DB_SESSION:
        log.warning("[CHARTS_TOOL] No context for DB save")
        return False

    try:
        from ..services.conversation_service import save_chart
        save_chart(_CURRENT_CONVERSATION_ID, base64_content, 'image', _CURRENT_DB_SESSION, title=title)
        log.info(f"[CHARTS_TOOL] Chart image saved to DB - conversation_id: {_CURRENT_CONVERSATION_ID}")
        return True
    except Exception as e:
        log.error(f"[CHARTS_TOOL] Failed to save chart image to DB: {e}")
        return False


@tool
def show_graph(data_json: str, title: str = "Scraped Data", chart_type: str = "line") -> str:
    """
    Creates and shows a graph from the provided data.
    'data_json' should be a JSON string representing a dictionary where keys are labels and values are numbers,
    or a dictionary with 'labels' and 'values' keys.
    Example: '{"Apple": 150, "Google": 200, "Amazon": 180}' or '{"labels": ["A", "B"], "values": [1, 2]}'
    'chart_type' can be 'line', 'bar', or 'pie'.
    """
    from ..tools.report import _CURRENT_CONVERSATION_ID

    log.info(f"[CHARTS_TOOL] Creating {chart_type} chart: {title}")
    
    try:
        data = json.loads(data_json)

        # Handle different JSON formats
        if isinstance(data, dict):
            if 'labels' in data and 'values' in data:
                labels = data['labels']
                values = data['values']
            else:
                labels = list(data.keys())
                values = list(data.values())
        elif isinstance(data, list):
            labels = [str(item.get('label', i)) for i, item in enumerate(data)]
            values = [item.get('value', 0) for item in data]
        else:
            log.error("[CHARTS_TOOL] Invalid data format for chart")
            return "Invalid data format. Expected a JSON object or list of objects."

        plt.figure(figsize=(10, 6))

        if chart_type == "bar":
            plt.bar(labels, values, color='skyblue')
        elif chart_type == "pie":
            plt.pie(values, labels=labels, autopct='%1.1f%%', startangle=140)
            plt.axis('equal')
        else:  # Default to line
            plt.plot(labels, values, marker='o', linestyle='-', color='b')
            plt.xticks(rotation=45)

        plt.title(title)
        plt.grid(True if chart_type != "pie" else False)
        plt.tight_layout()

        # Save to buffer instead of file
        buffer = io.BytesIO()
        plt.savefig(buffer, format='png')
        plt.close()
        buffer.seek(0)
        
        # Convert to base64
        base64_image = base64.b64encode(buffer.read()).decode('utf-8')
        buffer.close()

        # Save to database
        _save_chart_image_to_db(base64_image, title=title)

        # Build signed URL
        if _CURRENT_CONVERSATION_ID:
            chart_url = sign_url(
                f"{BASE_URL}/ai/insight/generated_chart.png",
                _CURRENT_CONVERSATION_ID
            )
            
            try:
                webbrowser.open(chart_url)
                log.info(f"[CHARTS_TOOL] Opened chart in browser: {chart_url}")
            except Exception as e:
                log.warning(f"[CHARTS_TOOL] Error opening browser: {e}")
        else:
            chart_url = f"{BASE_URL}/ai/insight/generated_chart.png"
            log.warning("[CHARTS_TOOL] No conversation_id available")

        log.info(f"[CHARTS_TOOL] Chart created successfully: {title}")
        return f"✅ **Chart created!** Title: {title}\n\n[View Chart]({chart_url})"
    except Exception as e:
        log.error(f"[CHARTS_TOOL] Error creating graph: {e}")
        return f"Error creating graph: {str(e)}"


@tool
def run_altair_code(code: str) -> str:
    """
    Executes Altair Python code to create and display a dynamic/interactive chart.
    The code MUST define an Altair chart object and assign it to a variable named 'chart'.
    This tool is PERFECT for maps, interactive bubbles, and complex data stories.
    """
    from ..tools.report import _CURRENT_CONVERSATION_ID

    log.info("[CHARTS_TOOL] Executing Altair chart code")
    
    try:
        # Define the execution context with common imports
        exec_globals = {
            'alt': alt,
            'pd': pd,
            'json': json,
        }
        local_vars = {}

        # Execute the code provided by the agent
        exec(code, exec_globals, local_vars)

        if 'chart' not in local_vars:
            if 'chart' in exec_globals:
                chart = exec_globals['chart']
            else:
                log.error("[CHARTS_TOOL] No 'chart' variable defined in Altair code")
                return "Error: The code must define a variable named 'chart' containing the Altair Chart object."
        else:
            chart = local_vars['chart']

        # Save chart to HTML string
        html_content = chart.to_html()

        # Save to database
        _save_chart_html_to_db(html_content, title="Interactive Altair Chart")

        # Build signed URL
        if _CURRENT_CONVERSATION_ID:
            chart_url = sign_url(
                f"{BASE_URL}/ai/insight/generated_chart.html",
                _CURRENT_CONVERSATION_ID
            )
            
            try:
                webbrowser.open(chart_url)
                log.info(f"[CHARTS_TOOL] Opened interactive chart in browser: {chart_url}")
            except Exception as e:
                log.warning(f"[CHARTS_TOOL] Error opening browser: {e}")
        else:
            chart_url = f"{BASE_URL}/ai/insight/generated_chart.html"
            log.warning("[CHARTS_TOOL] No conversation_id available")

        log.info("[CHARTS_TOOL] Interactive chart created successfully")
        return f"✅ **Interactive chart created!**\n\n[View Interactive Chart]({chart_url})"
    except Exception as e:
        log.error(f"[CHARTS_TOOL] Error executing Altair code: {e}")
        return f"Error executing Altair code: {str(e)}"
