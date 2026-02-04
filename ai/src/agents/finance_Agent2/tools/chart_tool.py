# ai/src/agents/finance_agent2/tools/chart_tool.py
"""
Chart generation tools for data visualization.
Uses Plotly for interactive charts.
"""
import os
import json
import base64
from pathlib import Path
from typing import Optional, List, Dict, Any
from uuid import uuid4

import plotly.express as px
import plotly.graph_objects as go
import plotly.io as pio
import pandas as pd
from langchain_core.tools import tool

from ..utils.logger import log
from ..config import TEMP_DIR
from .finance_tool import get_dataframe, get_current_conversation


# Store generated charts per conversation
_chart_storage: Dict[str, List[Dict[str, Any]]] = {}


def get_charts(conversation_id: str) -> List[Dict[str, Any]]:
    """Get all charts for a conversation."""
    return _chart_storage.get(conversation_id, [])


def add_chart(conversation_id: str, chart_data: Dict[str, Any]) -> None:
    """Add a chart to storage."""
    if conversation_id not in _chart_storage:
        _chart_storage[conversation_id] = []
    _chart_storage[conversation_id].append(chart_data)


def clear_charts(conversation_id: str) -> None:
    """Clear charts for a conversation."""
    if conversation_id in _chart_storage:
        del _chart_storage[conversation_id]


def _save_chart(fig: go.Figure, chart_type: str, title: str) -> Dict[str, Any]:
    """
    Save a Plotly figure and return chart data.
    Returns both HTML and base64 PNG for flexibility.
    """
    conversation_id = get_current_conversation()
    chart_id = str(uuid4())[:8]
    
    # Create charts directory if needed
    charts_dir = TEMP_DIR / "charts"
    charts_dir.mkdir(parents=True, exist_ok=True)
    
    # Save as HTML (interactive)
    html_path = charts_dir / f"{chart_id}.html"
    pio.write_html(fig, str(html_path), include_plotlyjs='cdn', full_html=False)
    
    # Generate base64 PNG (for embedding)
    try:
        img_bytes = pio.to_image(fig, format='png', width=800, height=500)
        img_base64 = base64.b64encode(img_bytes).decode('utf-8')
    except Exception as e:
        log.warning(f"Could not generate PNG: {e}. Using HTML only.")
        img_base64 = None
    
    # Generate JSON spec for frontend rendering
    chart_json = fig.to_json()
    
    chart_data = {
        "id": chart_id,
        "type": chart_type,
        "title": title,
        "html_path": str(html_path),
        "image_base64": img_base64,
        "plotly_json": chart_json
    }
    
    # Store chart
    if conversation_id:
        add_chart(conversation_id, chart_data)
    
    log.info(f"[CHART] Generated {chart_type} chart: {title}")
    
    return chart_data


@tool
def create_bar_chart(
    x_column: str,
    y_column: str,
    title: Optional[str] = None,
    color_column: Optional[str] = None,
    orientation: Optional[str] = "v"
) -> str:
    """
    Create a bar chart from the uploaded data.
    
    Args:
        x_column: Column name for X axis (categories)
        y_column: Column name for Y axis (values)
        title: Chart title (optional, auto-generated if not provided)
        color_column: Column to use for color grouping (optional)
        orientation: 'v' for vertical bars, 'h' for horizontal bars
        
    Returns:
        Message with chart ID that will be displayed
    """
    df = get_dataframe(get_current_conversation())
    if df is None:
        return "❌ No data available. Please upload a file first."
    
    # Validate columns
    if x_column not in df.columns:
        return f"❌ Column '{x_column}' not found. Available: {', '.join(df.columns)}"
    if y_column not in df.columns:
        return f"❌ Column '{y_column}' not found. Available: {', '.join(df.columns)}"
    
    # Auto-generate title
    if not title:
        title = f"{y_column} by {x_column}"
    
    try:
        # Aggregate data if needed
        if df[x_column].dtype == 'object' or df[x_column].nunique() < 50:
            agg_df = df.groupby(x_column)[y_column].sum().reset_index()
        else:
            agg_df = df[[x_column, y_column]].head(50)
        
        # Create chart
        if color_column and color_column in df.columns:
            agg_df = df.groupby([x_column, color_column])[y_column].sum().reset_index()
            fig = px.bar(agg_df, x=x_column, y=y_column, color=color_column, 
                        title=title, orientation=orientation)
        else:
            fig = px.bar(agg_df, x=x_column, y=y_column, title=title, 
                        orientation=orientation)
        
        # Style
        fig.update_layout(
            template="plotly_white",
            font=dict(size=12),
            title_font_size=16,
            showlegend=True if color_column else False
        )
        
        chart_data = _save_chart(fig, "bar", title)
        
        return f"""📊 **Bar Chart Created: {title}**

[CHART_ID:{chart_data['id']}]

The chart shows {y_column} values grouped by {x_column}.
"""
    except Exception as e:
        log.error(f"[CHART] Error creating bar chart: {e}")
        return f"❌ Error creating chart: {str(e)}"


@tool
def create_line_chart(
    x_column: str,
    y_column: str,
    title: Optional[str] = None,
    color_column: Optional[str] = None
) -> str:
    """
    Create a line chart from the uploaded data. Best for time series or trends.
    
    Args:
        x_column: Column name for X axis (usually dates or sequential values)
        y_column: Column name for Y axis (values)
        title: Chart title (optional)
        color_column: Column to use for multiple lines (optional)
        
    Returns:
        Message with chart ID that will be displayed
    """
    df = get_dataframe(get_current_conversation())
    if df is None:
        return "❌ No data available. Please upload a file first."
    
    if x_column not in df.columns:
        return f"❌ Column '{x_column}' not found. Available: {', '.join(df.columns)}"
    if y_column not in df.columns:
        return f"❌ Column '{y_column}' not found. Available: {', '.join(df.columns)}"
    
    if not title:
        title = f"{y_column} over {x_column}"
    
    try:
        # Sort by x column if it looks like a date
        plot_df = df.copy()
        try:
            plot_df[x_column] = pd.to_datetime(plot_df[x_column])
            plot_df = plot_df.sort_values(x_column)
        except:
            pass
        
        if color_column and color_column in df.columns:
            fig = px.line(plot_df, x=x_column, y=y_column, color=color_column, 
                         title=title, markers=True)
        else:
            fig = px.line(plot_df, x=x_column, y=y_column, title=title, markers=True)
        
        fig.update_layout(
            template="plotly_white",
            font=dict(size=12),
            title_font_size=16
        )
        
        chart_data = _save_chart(fig, "line", title)
        
        return f"""📈 **Line Chart Created: {title}**

[CHART_ID:{chart_data['id']}]

The chart shows the trend of {y_column} across {x_column}.
"""
    except Exception as e:
        log.error(f"[CHART] Error creating line chart: {e}")
        return f"❌ Error creating chart: {str(e)}"


@tool
def create_pie_chart(
    category_column: str,
    value_column: str,
    title: Optional[str] = None,
    top_n: Optional[int] = 10
) -> str:
    """
    Create a pie chart showing distribution of values by category.
    
    Args:
        category_column: Column with category names
        value_column: Column with numeric values to sum
        title: Chart title (optional)
        top_n: Show only top N categories (default 10, others grouped as "Other")
        
    Returns:
        Message with chart ID that will be displayed
    """
    df = get_dataframe(get_current_conversation())
    if df is None:
        return "❌ No data available. Please upload a file first."
    
    if category_column not in df.columns:
        return f"❌ Column '{category_column}' not found. Available: {', '.join(df.columns)}"
    if value_column not in df.columns:
        return f"❌ Column '{value_column}' not found. Available: {', '.join(df.columns)}"
    
    if not title:
        title = f"Distribution of {value_column} by {category_column}"
    
    try:
        # Aggregate
        agg_df = df.groupby(category_column)[value_column].sum().reset_index()
        agg_df = agg_df.sort_values(value_column, ascending=False)
        
        # Top N + Other
        if len(agg_df) > top_n:
            top_df = agg_df.head(top_n)
            other_sum = agg_df.iloc[top_n:][value_column].sum()
            other_row = pd.DataFrame({category_column: ["Other"], value_column: [other_sum]})
            agg_df = pd.concat([top_df, other_row], ignore_index=True)
        
        fig = px.pie(agg_df, names=category_column, values=value_column, title=title,
                    hole=0.3)  # Donut style
        
        fig.update_layout(
            template="plotly_white",
            font=dict(size=12),
            title_font_size=16
        )
        
        fig.update_traces(textposition='inside', textinfo='percent+label')
        
        chart_data = _save_chart(fig, "pie", title)
        
        return f"""🥧 **Pie Chart Created: {title}**

[CHART_ID:{chart_data['id']}]

The chart shows the distribution of {value_column} across different {category_column} categories.
"""
    except Exception as e:
        log.error(f"[CHART] Error creating pie chart: {e}")
        return f"❌ Error creating chart: {str(e)}"


@tool
def create_scatter_chart(
    x_column: str,
    y_column: str,
    title: Optional[str] = None,
    color_column: Optional[str] = None,
    size_column: Optional[str] = None
) -> str:
    """
    Create a scatter plot to show relationship between two numeric columns.
    
    Args:
        x_column: Column name for X axis
        y_column: Column name for Y axis
        title: Chart title (optional)
        color_column: Column to use for point colors (optional)
        size_column: Column to use for point sizes (optional)
        
    Returns:
        Message with chart ID that will be displayed
    """
    df = get_dataframe(get_current_conversation())
    if df is None:
        return "❌ No data available. Please upload a file first."
    
    if x_column not in df.columns:
        return f"❌ Column '{x_column}' not found. Available: {', '.join(df.columns)}"
    if y_column not in df.columns:
        return f"❌ Column '{y_column}' not found. Available: {', '.join(df.columns)}"
    
    if not title:
        title = f"{y_column} vs {x_column}"
    
    try:
        fig = px.scatter(
            df, x=x_column, y=y_column, 
            color=color_column if color_column and color_column in df.columns else None,
            size=size_column if size_column and size_column in df.columns else None,
            title=title,
            opacity=0.7
        )
        
        fig.update_layout(
            template="plotly_white",
            font=dict(size=12),
            title_font_size=16
        )
        
        chart_data = _save_chart(fig, "scatter", title)
        
        return f"""🔵 **Scatter Chart Created: {title}**

[CHART_ID:{chart_data['id']}]

The chart shows the relationship between {x_column} and {y_column}.
"""
    except Exception as e:
        log.error(f"[CHART] Error creating scatter chart: {e}")
        return f"❌ Error creating chart: {str(e)}"


@tool
def create_histogram(
    column: str,
    title: Optional[str] = None,
    bins: Optional[int] = 30,
    color_column: Optional[str] = None
) -> str:
    """
    Create a histogram showing the distribution of a numeric column.
    
    Args:
        column: Column name to analyze
        title: Chart title (optional)
        bins: Number of bins (default 30)
        color_column: Column to use for stacked colors (optional)
        
    Returns:
        Message with chart ID that will be displayed
    """
    df = get_dataframe(get_current_conversation())
    if df is None:
        return "❌ No data available. Please upload a file first."
    
    if column not in df.columns:
        return f"❌ Column '{column}' not found. Available: {', '.join(df.columns)}"
    
    if not title:
        title = f"Distribution of {column}"
    
    try:
        fig = px.histogram(
            df, x=column, nbins=bins,
            color=color_column if color_column and color_column in df.columns else None,
            title=title
        )
        
        fig.update_layout(
            template="plotly_white",
            font=dict(size=12),
            title_font_size=16,
            bargap=0.1
        )
        
        chart_data = _save_chart(fig, "histogram", title)
        
        return f"""📊 **Histogram Created: {title}**

[CHART_ID:{chart_data['id']}]

The histogram shows the frequency distribution of {column} values.
"""
    except Exception as e:
        log.error(f"[CHART] Error creating histogram: {e}")
        return f"❌ Error creating chart: {str(e)}"


@tool
def create_heatmap(
    columns: Optional[str] = None,
    title: Optional[str] = None
) -> str:
    """
    Create a correlation heatmap for numeric columns.
    
    Args:
        columns: Comma-separated list of columns to include (optional, uses all numeric if not provided)
        title: Chart title (optional)
        
    Returns:
        Message with chart ID that will be displayed
    """
    df = get_dataframe(get_current_conversation())
    if df is None:
        return "❌ No data available. Please upload a file first."
    
    if not title:
        title = "Correlation Heatmap"
    
    try:
        # Select numeric columns
        if columns:
            col_list = [c.strip() for c in columns.split(',')]
            numeric_df = df[col_list].select_dtypes(include=['number'])
        else:
            numeric_df = df.select_dtypes(include=['number'])
        
        if len(numeric_df.columns) < 2:
            return "❌ Need at least 2 numeric columns for a correlation heatmap."
        
        # Calculate correlation
        corr_matrix = numeric_df.corr()
        
        fig = px.imshow(
            corr_matrix,
            text_auto='.2f',
            aspect='auto',
            title=title,
            color_continuous_scale='RdBu_r',
            zmin=-1, zmax=1
        )
        
        fig.update_layout(
            template="plotly_white",
            font=dict(size=12),
            title_font_size=16
        )
        
        chart_data = _save_chart(fig, "heatmap", title)
        
        return f"""🔥 **Correlation Heatmap Created: {title}**

[CHART_ID:{chart_data['id']}]

The heatmap shows correlations between numeric columns. Values range from -1 (negative correlation) to +1 (positive correlation).
"""
    except Exception as e:
        log.error(f"[CHART] Error creating heatmap: {e}")
        return f"❌ Error creating chart: {str(e)}"


@tool
def create_box_plot(
    y_column: str,
    x_column: Optional[str] = None,
    title: Optional[str] = None
) -> str:
    """
    Create a box plot showing statistical distribution of values.
    
    Args:
        y_column: Column with numeric values
        x_column: Column for grouping/categories (optional)
        title: Chart title (optional)
        
    Returns:
        Message with chart ID that will be displayed
    """
    df = get_dataframe(get_current_conversation())
    if df is None:
        return "❌ No data available. Please upload a file first."
    
    if y_column not in df.columns:
        return f"❌ Column '{y_column}' not found. Available: {', '.join(df.columns)}"
    
    if not title:
        if x_column:
            title = f"Distribution of {y_column} by {x_column}"
        else:
            title = f"Distribution of {y_column}"
    
    try:
        fig = px.box(
            df, 
            x=x_column if x_column and x_column in df.columns else None,
            y=y_column, 
            title=title,
            points="outliers"
        )
        
        fig.update_layout(
            template="plotly_white",
            font=dict(size=12),
            title_font_size=16
        )
        
        chart_data = _save_chart(fig, "box", title)
        
        return f"""📦 **Box Plot Created: {title}**

[CHART_ID:{chart_data['id']}]

The box plot shows the statistical distribution including median, quartiles, and outliers.
"""
    except Exception as e:
        log.error(f"[CHART] Error creating box plot: {e}")
        return f"❌ Error creating chart: {str(e)}"


# Export all chart tools
chart_tools = [
    create_bar_chart,
    create_line_chart,
    create_pie_chart,
    create_scatter_chart,
    create_histogram,
    create_heatmap,
    create_box_plot
]


def get_latest_chart(conversation_id: str) -> Optional[Dict[str, Any]]:
    """Get the most recent chart for a conversation."""
    charts = get_charts(conversation_id)
    return charts[-1] if charts else None
