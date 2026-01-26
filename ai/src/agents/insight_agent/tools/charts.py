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

from ..utils.logger import log
from ai.src.utils.signed_urls import sign_url

load_dotenv()

# Base URL from environment
BASE_URL = os.getenv("BASE_URL")


def _save_chart_html_to_db(html_content: str):
    """Save interactive chart HTML to database using current context."""
    from ..tools.report import _CURRENT_CONVERSATION_ID, _CURRENT_DB_SESSION

    if not _CURRENT_CONVERSATION_ID or not _CURRENT_DB_SESSION:
        log.warning("[CHARTS_TOOL] No context for DB save")
        return False

    try:
        from ..services.conversation_service import save_chart_html
        save_chart_html(_CURRENT_CONVERSATION_ID, html_content, _CURRENT_DB_SESSION)
        log.info(f"[CHARTS_TOOL] Chart HTML saved to DB - conversation_id: {_CURRENT_CONVERSATION_ID}")
        return True
    except Exception as e:
        log.error(f"[CHARTS_TOOL] Failed to save chart HTML to DB: {e}")
        return False


def _save_chart_image_to_db(base64_content: str):
    """Save static chart image (base64) to database using current context."""
    from ..tools.report import _CURRENT_CONVERSATION_ID, _CURRENT_DB_SESSION

    if not _CURRENT_CONVERSATION_ID or not _CURRENT_DB_SESSION:
        log.warning("[CHARTS_TOOL] No context for DB save")
        return False

    try:
        from ..services.conversation_service import save_chart_image
        save_chart_image(_CURRENT_CONVERSATION_ID, base64_content, _CURRENT_DB_SESSION)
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
        _save_chart_image_to_db(base64_image)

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
        _save_chart_html_to_db(html_content)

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
