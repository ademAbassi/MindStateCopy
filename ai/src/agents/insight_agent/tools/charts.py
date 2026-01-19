# ai/src/agents/insight_agent/tools/charts.py
"""Chart visualization tools using Matplotlib and Altair."""

import os
import json

import altair as alt
import pandas as pd
import matplotlib
matplotlib.use('Agg')  # Use non-interactive backend
import matplotlib.pyplot as plt
from langchain.tools import tool

from ai.src.agents.insight_agent.utils.logger import log

# Directory for generated chart files
CHARTS_OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "../outputs")
os.makedirs(CHARTS_OUTPUT_DIR, exist_ok=True)


@tool
def show_graph(data_json: str, title: str = "Scraped Data", chart_type: str = "line") -> str:
    """
    Creates and shows a graph from the provided data.
    'data_json' should be a JSON string representing a dictionary where keys are labels and values are numbers,
    or a dictionary with 'labels' and 'values' keys.
    Example: '{"Apple": 150, "Google": 200, "Amazon": 180}' or '{"labels": ["A", "B"], "values": [1, 2]}'
    'chart_type' can be 'line', 'bar', or 'pie'.
    """
    log.info(f"Creating {chart_type} chart: {title}")
    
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
            log.error("Invalid data format for chart")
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

        output_file = os.path.join(CHARTS_OUTPUT_DIR, "scraped_graph.png")
        plt.savefig(output_file)
        plt.close()

        # Attempt to open the image using the default system viewer
        try:
            os.startfile(output_file)
        except Exception:
            os.system(f"start {output_file}")

        log.info(f"Chart saved to {output_file}")
        return f"Graph successfully created and saved in 'outputs/scraped_graph.png'. It should be automatically opened in your default image viewer."
    except Exception as e:
        log.error(f"Error creating graph: {e}")
        return f"Error creating graph: {str(e)}"


@tool
def run_altair_code(code: str) -> str:
    """
    Executes Altair Python code to create and display a dynamic/interactive chart.
    The code MUST define an Altair chart object and assign it to a variable named 'chart'.
    This tool is PERFECT for maps, interactive bubbles, and complex data stories.
    The tool will automatically save the chart as 'interactive_chart.html' and open it.

    Example for a World Map with Data:
    code = \"\"\"
import altair as alt
import pandas as pd
from vega_datasets import data

# 1. Your scraped data
stats = pd.DataFrame([
    {'country': 'China', 'value': 1400},
    {'country': 'India', 'value': 1300},
    {'country': 'United States', 'value': 330}
])

# 2. World map geometry
countries = alt.topo_feature(data.world_110m.url, 'countries')

# 3. Create the chart with a lookup (merging geometry with your data)
chart = alt.Chart(countries).mark_geoshape().encode(
    color='value:Q',
    tooltip=['country:N', 'value:Q']
).transform_lookup(
    lookup='properties.name',
    from_=alt.LookupData(stats, 'country', ['value'])
).project('equalEarth').properties(width=800, height=400, title='Global Map')
    \"\"\"
    """
    log.info("Executing Altair chart code")
    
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
                log.error("No 'chart' variable defined in Altair code")
                return "Error: The code must define a variable named 'chart' containing the Altair Chart object."
        else:
            chart = local_vars['chart']

        output_file = os.path.join(CHARTS_OUTPUT_DIR, "interactive_chart.html")
        chart.save(output_file)

        # Open the HTML file
        try:
            os.startfile(output_file)
        except Exception:
            os.system(f"start {output_file}")

        log.info(f"Interactive chart saved to {output_file}")
        return f"Interactive chart successfully created and saved in 'outputs/interactive_chart.html'. It should be automatically opened in your default web browser."
    except Exception as e:
        log.error(f"Error executing Altair code: {e}")
        return f"Error executing Altair code: {str(e)}"
