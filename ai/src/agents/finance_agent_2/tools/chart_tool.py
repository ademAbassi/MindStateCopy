# ai/src/agents/finance_agent2/tools/chart_tool.py
"""
Chart generation tools for data visualization.
Uses Plotly for interactive charts and saves them to MinIO for persistence.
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
from ai.src.clients.object.minio_storage import upload_file, MINIO_BUCKET


# ── Professional Color Palettes ──────────────────────────────────────
COLOR_PALETTE = [
    '#6366F1',  # Indigo
    '#F59E0B',  # Amber
    '#10B981',  # Emerald
    '#EF4444',  # Red
    '#8B5CF6',  # Violet
    '#EC4899',  # Pink
    '#14B8A6',  # Teal
    '#F97316',  # Orange
    '#3B82F6',  # Blue
    '#84CC16',  # Lime
    '#06B6D4',  # Cyan
    '#E11D48',  # Rose
]

# Base hues for graduated gradients (hue, saturation)
# Each gradient goes from light → dark of the same hue family
GRADIENT_HUES = {
    'indigo':  {'light': '#C7D2FE', 'mid': '#818CF8', 'dark': '#4338CA'},
    'emerald': {'light': '#A7F3D0', 'mid': '#34D399', 'dark': '#047857'},
    'amber':   {'light': '#FDE68A', 'mid': '#FBBF24', 'dark': '#B45309'},
    'rose':    {'light': '#FECDD3', 'mid': '#FB7185', 'dark': '#BE123C'},
    'sky':     {'light': '#BAE6FD', 'mid': '#38BDF8', 'dark': '#0369A1'},
    'violet':  {'light': '#DDD6FE', 'mid': '#A78BFA', 'dark': '#6D28D9'},
}


def _graduated_colors(values: pd.Series, base_hue: str = 'indigo') -> list:
    """
    Generate graduated colors from light → dark based on value magnitude.
    Higher values get darker shades.
    """
    import colorsys
    n = len(values)
    if n == 0:
        return []

    # Hue presets (HSL-based)
    hue_map = {
        'indigo':  (0.65, 0.75),
        'emerald': (0.42, 0.70),
        'amber':   (0.11, 0.85),
        'rose':    (0.95, 0.75),
        'sky':     (0.56, 0.75),
        'violet':  (0.75, 0.70),
    }
    h, s = hue_map.get(base_hue, (0.65, 0.75))

    # Rank values: smallest → lightest, largest → darkest
    ranked = values.rank(method='min').values
    min_r, max_r = ranked.min(), ranked.max()

    colors = []
    for r in ranked:
        # Lightness from 0.85 (lightest) to 0.35 (darkest)
        if max_r == min_r:
            lightness = 0.55
        else:
            t = (r - min_r) / (max_r - min_r)
            lightness = 0.82 - (t * 0.47)  # 0.82 → 0.35
        rgb = colorsys.hls_to_rgb(h, lightness, s)
        hex_color = '#{:02x}{:02x}{:02x}'.format(
            int(rgb[0] * 255), int(rgb[1] * 255), int(rgb[2] * 255)
        )
        colors.append(hex_color)
    return colors


def _coerce_numeric(series: pd.Series) -> pd.Series:
    """
    Robustly convert a Series to numeric values.
    Strips currency symbols, commas, whitespace, and percentage signs.
    """
    if pd.api.types.is_numeric_dtype(series):
        return series
    cleaned = (
        series.astype(str)
        .str.replace(r'[\$€£¥₹,\s]', '', regex=True)
        .str.replace(r'%$', '', regex=True)
        .str.strip()
    )
    return pd.to_numeric(cleaned, errors='coerce')


def _apply_professional_layout(fig: go.Figure, title: str, chart_type: str = '') -> None:
    """
    Apply a professional, modern layout to any Plotly figure.
    Does NOT set template — default Plotly template is used during Python
    rendering (for PNGs), then the template is stripped from the JSON
    in _save_chart before sending to the frontend.
    """
    fig.update_layout(
        title=dict(
            text=f'<b>{title}</b>',
            font=dict(size=18, color='#1F2937', family='Inter, system-ui, sans-serif'),
            x=0.5,
            xanchor='center',
        ),
        font=dict(size=12, color='#4B5563', family='Inter, system-ui, sans-serif'),
        plot_bgcolor='#FFFFFF',
        paper_bgcolor='#FFFFFF',
        margin=dict(l=100, r=30, t=70, b=80),
        legend=dict(
            bgcolor='rgba(255,255,255,0.9)',
            bordercolor='#E5E7EB',
            borderwidth=1,
            font=dict(size=11),
        ),
        hoverlabel=dict(
            bgcolor='#1F2937',
            font_size=12,
            font_color='white',
            bordercolor='#374151',
        ),
    )
    # Subtle gridlines
    fig.update_xaxes(
        showgrid=False,
        showline=True,
        linewidth=1,
        linecolor='#E5E7EB',
        tickfont=dict(size=11, color='#6B7280'),
        title_font=dict(size=13, color='#374151'),
    )
    fig.update_yaxes(
        showgrid=True,
        gridwidth=1,
        gridcolor='#F3F4F6',
        showline=True,
        linewidth=1,
        linecolor='#E5E7EB',
        tickfont=dict(size=11, color='#6B7280'),
        title_font=dict(size=13, color='#374151'),
    )

    # For bar / line / scatter — detect if Y values are large and
    # auto-apply a tick suffix so users see "10M" not "10,000,000"
    if chart_type in ('bar', 'line', 'scatter', 'box', 'histogram'):
        _apply_smart_tick_format(fig)


def _apply_smart_tick_format(fig: go.Figure) -> None:
    """
    Auto-detect the magnitude of Y-axis values and apply an appropriate
    tick format so axis labels stay readable (e.g. 10M instead of 10,000,000).
    """
    try:
        # Extract max absolute Y value from all traces
        max_val = 0
        for trace in fig.data:
            y_data = getattr(trace, 'y', None)
            if y_data is not None:
                nums = [abs(float(v)) for v in y_data if v is not None]
                if nums:
                    max_val = max(max_val, max(nums))

        if max_val >= 1_000_000_000:
            fig.update_yaxes(tickformat=',.2s')  # e.g. 1.5G
        elif max_val >= 1_000_000:
            fig.update_yaxes(tickformat=',.2s')  # e.g. 15M
        elif max_val >= 10_000:
            fig.update_yaxes(tickformat=',.0f')  # e.g. 50,000
        else:
            fig.update_yaxes(tickformat=',.2f')  # e.g. 1,234.56
    except Exception:
        # Fallback — comma-separated
        fig.update_yaxes(tickformat=',')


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


def _save_chart(fig: go.Figure, chart_type: str, title: str, metadata: dict = None) -> Dict[str, Any]:
    """
    Save a Plotly figure to MinIO and database, return chart data.
    Saves as HTML (interactive), PNG (snapshot), and JSON (plotly spec).
    Persists chart record to DB so it survives server restarts.
    """
    conversation_id = get_current_conversation()
    if not conversation_id:
        log.warning("[CHART] No conversation ID set, chart will not be persisted")
        return {}
        
    chart_id = str(uuid4())[:8]
    
    # Create charts directory if needed
    charts_dir = TEMP_DIR / "charts" / conversation_id
    charts_dir.mkdir(parents=True, exist_ok=True)
    
    # Define file paths
    html_file = charts_dir / f"{chart_id}.html"
    png_file = charts_dir / f"{chart_id}.png"
    json_file = charts_dir / f"{chart_id}.json"
    
    # Save as HTML (interactive)
    pio.write_html(fig, str(html_file), include_plotlyjs='cdn', full_html=False)
    
    # Generate PNG (for embedding/thumbnails)
    img_base64 = None
    try:
        img_bytes = pio.to_image(fig, format='png', width=800, height=500)
        img_base64 = base64.b64encode(img_bytes).decode('utf-8')
        with open(png_file, 'wb') as f:
            f.write(img_bytes)
    except Exception as e:
        log.warning(f"[CHART] Could not generate PNG: {e}. Using HTML only.")
    
    # Save Plotly JSON spec — strip the template so the frontend
    # only sees explicit trace colors (graduated palette), not defaults.
    chart_json_raw = json.loads(fig.to_json())
    chart_json_raw.get('layout', {}).pop('template', None)
    chart_json = json.dumps(chart_json_raw)
    with open(json_file, 'w', encoding='utf-8') as f:
        f.write(chart_json)
    
    # Upload to MinIO for persistence
    minio_prefix = f"finance_charts/{conversation_id}"
    html_minio_path = None
    png_minio_path = None
    json_minio_path = None
    
    try:
        html_minio_path = f"{minio_prefix}/{chart_id}.html"
        upload_file(str(html_file), html_minio_path, MINIO_BUCKET)
        log.info(f"[CHART] Uploaded HTML to MinIO: {html_minio_path}")
        
        if png_file.exists():
            png_minio_path = f"{minio_prefix}/{chart_id}.png"
            upload_file(str(png_file), png_minio_path, MINIO_BUCKET)
            log.info(f"[CHART] Uploaded PNG to MinIO: {png_minio_path}")
        
        json_minio_path = f"{minio_prefix}/{chart_id}.json"
        upload_file(str(json_file), json_minio_path, MINIO_BUCKET)
        log.info(f"[CHART] Uploaded JSON to MinIO: {json_minio_path}")
        
    except Exception as e:
        log.error(f"[CHART] Failed to upload to MinIO: {e}")
    
    chart_data = {
        "id": chart_id,
        "type": chart_type,
        "title": title,
        "conversation_id": conversation_id,
        "html_path": str(html_file),
        "html_minio_path": html_minio_path,
        "png_minio_path": png_minio_path,
        "json_minio_path": json_minio_path,
        "image_base64": img_base64,
        "plotly_json": chart_json,
        "chart_metadata": metadata or {}
    }
    
    # Store chart in memory for current request
    add_chart(conversation_id, chart_data)
    
    # ── Persist to database ──────────────────────────────────────────
    _persist_chart_to_db(chart_data)
    
    log.info(f"[CHART] Generated and saved {chart_type} chart: {title} (ID: {chart_id})")
    
    return chart_data


def _persist_chart_to_db(chart_data: Dict[str, Any]) -> None:
    """Save a chart record to the database for later retrieval."""
    try:
        from ai.src.data.db import SessionLocal
        from ..db.models import FinanceChart, FinanceConversation

        db = SessionLocal()
        try:
            # Look up user_id from the conversation
            conv = db.query(FinanceConversation).filter(
                FinanceConversation.id == chart_data["conversation_id"]
            ).first()
            user_id = conv.user_id if conv else "unknown"

            meta = chart_data.get("chart_metadata", {}) or {}
            record = FinanceChart(
                id=chart_data["id"],
                conversation_id=chart_data["conversation_id"],
                user_id=user_id,
                chart_type=chart_data["type"],
                title=chart_data["title"],
                html_minio_path=chart_data.get("html_minio_path"),
                png_minio_path=chart_data.get("png_minio_path"),
                json_minio_path=chart_data.get("json_minio_path"),
                plotly_json=chart_data.get("plotly_json"),
                x_column=meta.get("x_column"),
                y_column=meta.get("y_column") or meta.get("column"),
                chart_metadata=meta,
            )
            db.add(record)
            db.commit()
            log.info(f"[CHART] Persisted chart {chart_data['id']} to database")
        except Exception as inner:
            db.rollback()
            log.error(f"[CHART] DB persist failed: {inner}")
        finally:
            db.close()
    except Exception as outer:
        log.error(f"[CHART] Could not persist chart to DB: {outer}")


def get_charts_from_db(conversation_id: str) -> List[Dict[str, Any]]:
    """
    Retrieve all saved charts for a conversation from the database.
    Used when loading history so charts survive server restarts.
    """
    try:
        from ai.src.data.db import SessionLocal
        from ..db.models import FinanceChart

        db = SessionLocal()
        try:
            rows = (
                db.query(FinanceChart)
                .filter(FinanceChart.conversation_id == conversation_id)
                .order_by(FinanceChart.created_at.asc())
                .all()
            )
            return [
                {
                    "id": r.id,
                    "type": r.chart_type,
                    "title": r.title,
                    "plotly_json": r.plotly_json,
                }
                for r in rows
            ]
        finally:
            db.close()
    except Exception as e:
        log.error(f"[CHART] Failed to load charts from DB: {e}")
        return []


@tool
def create_bar_chart(
    x_column: str,
    y_column: str,
    title: Optional[str] = None,
    color_column: Optional[str] = None,
    orientation: Optional[str] = "v",
    insight: Optional[str] = None
) -> str:
    """
    Create a bar chart from the uploaded data.
    
    Args:
        x_column: Column name for X axis (categories)
        y_column: Column name for Y axis (values)
        title: Chart title (optional, auto-generated if not provided)
        color_column: Column to use for color grouping (optional)
        orientation: 'v' for vertical bars, 'h' for horizontal bars
        insight: Detailed analytical commentary about what this chart shows.
                 REQUIRED: Provide 2-3 sentences of deep insight.
        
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
        # Ensure y_column is numeric (handles "$1,234", "50%", etc.)
        df = df.copy()
        df[y_column] = _coerce_numeric(df[y_column])
        df = df.dropna(subset=[y_column])  # drop rows that couldn't be converted

        if df[y_column].empty:
            return f"❌ Column '{y_column}' has no numeric values after conversion."

        # Aggregate data if needed
        if color_column and color_column in df.columns:
            agg_df = df.groupby([x_column, color_column])[y_column].sum().reset_index()
            agg_df[y_column] = pd.to_numeric(agg_df[y_column], errors='coerce')
            fig = px.bar(
                agg_df, x=x_column, y=y_column, color=color_column,
                title=title, orientation=orientation,
                color_discrete_sequence=COLOR_PALETTE,
            )
        else:
            # ALWAYS aggregate by x_column — no matter how many unique values
            agg_df = df.groupby(x_column)[y_column].sum().reset_index()
            agg_df[y_column] = pd.to_numeric(agg_df[y_column], errors='coerce')
            agg_df = agg_df.dropna(subset=[y_column])
            agg_df = agg_df.sort_values(y_column, ascending=False)

            # If too many categories, take top N
            MAX_BARS = 30
            if len(agg_df) > MAX_BARS:
                agg_df = agg_df.head(MAX_BARS)

            # Graduated gradient colors: lightest → darkest based on value
            grad_colors = _graduated_colors(agg_df[y_column], base_hue='indigo')

            # Convert to plain Python floats so JSON serialization is numeric
            y_vals = agg_df[y_column].astype(float).tolist()
            x_vals = agg_df[x_column].tolist()

            # Smart text labels: abbreviate large numbers, hide if too many bars
            show_text = len(y_vals) <= 15
            if show_text:
                text_labels = []
                for v in y_vals:
                    av = abs(v)
                    if av >= 1_000_000_000:
                        text_labels.append(f'{v/1_000_000_000:.1f}B')
                    elif av >= 1_000_000:
                        text_labels.append(f'{v/1_000_000:.1f}M')
                    elif av >= 1_000:
                        text_labels.append(f'{v/1_000:.1f}K')
                    else:
                        text_labels.append(f'{v:,.2f}')
            else:
                text_labels = None

            bar_kwargs = dict(
                x=x_vals if orientation == 'v' else y_vals,
                y=y_vals if orientation == 'v' else x_vals,
                marker=dict(
                    color=grad_colors,
                    line=dict(width=0.5, color='rgba(255,255,255,0.3)'),
                ),
                orientation=orientation,
            )
            if text_labels:
                bar_kwargs['text'] = text_labels
                bar_kwargs['textposition'] = 'outside'
                bar_kwargs['textfont'] = dict(size=10, color='#374151')

            fig = go.Figure(go.Bar(**bar_kwargs))
            fig.update_layout(title=title)

        # Professional styling
        _apply_professional_layout(fig, title, 'bar')
        fig.update_layout(showlegend=bool(color_column))

        # Add proper axis titles
        x_label = x_column.replace('_', ' ').replace('.', ' – ')
        y_label = y_column.replace('_', ' ').replace('.', ' – ')
        if orientation == 'v':
            fig.update_xaxes(title_text=x_label)
            fig.update_yaxes(title_text=y_label)
        else:
            fig.update_xaxes(title_text=y_label)
            fig.update_yaxes(title_text=x_label)

        # Force linear numeric axis with autorange — no autoscale click needed
        fig.update_yaxes(
            type='linear',
            autorange=True,
            tickformat=',',
            rangemode='tozero',
        )

        # Save chart with metadata
        metadata = {
            "x_column": x_column,
            "y_column": y_column,
            "color_column": color_column,
            "orientation": orientation,
            "insight": insight
        }
        chart_data = _save_chart(fig, "bar", title, metadata)
        
        insight_text = f"\n\n**Analysis:** {insight}" if insight else ""
        return f"""📊 **Bar Chart Created: {title}**

[CHART_ID:{chart_data['id']}]

The chart shows {y_column} values grouped by {x_column}.{insight_text}
"""
    except Exception as e:
        log.error(f"[CHART] Error creating bar chart: {e}")
        return f"❌ Error creating chart: {str(e)}"


@tool
def create_line_chart(
    x_column: str,
    y_column: str,
    title: Optional[str] = None,
    color_column: Optional[str] = None,
    insight: Optional[str] = None
) -> str:
    """
    Create a line chart from the uploaded data. Best for time series or trends.
    
    Args:
        x_column: Column name for X axis (usually dates or sequential values)
        y_column: Column name for Y axis (values)
        title: Chart title (optional)
        color_column: Column to use for multiple lines (optional)
        insight: Detailed analytical commentary about what this chart shows.
                 REQUIRED: Provide 2-3 sentences of deep insight.
        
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
        plot_df[y_column] = _coerce_numeric(plot_df[y_column])
        plot_df = plot_df.dropna(subset=[y_column])
        try:
            plot_df[x_column] = pd.to_datetime(plot_df[x_column])
            plot_df = plot_df.sort_values(x_column)
        except:
            pass
        
        if color_column and color_column in df.columns:
            fig = px.line(plot_df, x=x_column, y=y_column, color=color_column, 
                         title=title, markers=True,
                         color_discrete_sequence=COLOR_PALETTE)
        else:
            fig = px.line(plot_df, x=x_column, y=y_column, title=title, markers=True,
                         color_discrete_sequence=COLOR_PALETTE)
            # Make line thicker and add fill
            fig.update_traces(
                line=dict(width=3),
                marker=dict(size=7, line=dict(width=2, color='white')),
                fill='tozeroy',
                fillcolor='rgba(99, 102, 241, 0.08)',
            )

        _apply_professional_layout(fig, title, 'line')

        # Axis titles
        fig.update_xaxes(title_text=x_column.replace('_', ' ').replace('.', ' \u2013 '))
        fig.update_yaxes(
            title_text=y_column.replace('_', ' ').replace('.', ' \u2013 '),
            type='linear', autorange=True, rangemode='tozero',
        )

        metadata = {"x_column": x_column, "y_column": y_column, "insight": insight}
        chart_data = _save_chart(fig, "line", title, metadata)
        
        insight_text = f"\n\n**Analysis:** {insight}" if insight else ""
        return f"""📈 **Line Chart Created: {title}**

[CHART_ID:{chart_data['id']}]

The chart shows the trend of {y_column} across {x_column}.{insight_text}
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
        # Coerce numeric
        df = df.copy()
        df[value_column] = _coerce_numeric(df[value_column])
        df = df.dropna(subset=[value_column])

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
                    hole=0.4, color_discrete_sequence=COLOR_PALETTE)
        
        _apply_professional_layout(fig, title, 'pie')
        fig.update_traces(
            textposition='inside',
            textinfo='percent+label',
            textfont_size=11,
            marker=dict(line=dict(color='white', width=2)),
            pull=[0.03] * len(agg_df),
        )
        
        metadata = {"category_column": category_column, "value_column": value_column}
        chart_data = _save_chart(fig, "pie", title, metadata)
        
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
        df = df.copy()
        df[x_column] = _coerce_numeric(df[x_column])
        df[y_column] = _coerce_numeric(df[y_column])
        df = df.dropna(subset=[x_column, y_column])

        fig = px.scatter(
            df, x=x_column, y=y_column, 
            color=color_column if color_column and color_column in df.columns else None,
            size=size_column if size_column and size_column in df.columns else None,
            title=title,
            opacity=0.75,
            color_discrete_sequence=COLOR_PALETTE,
        )
        fig.update_traces(marker=dict(line=dict(width=1, color='white')))
        
        _apply_professional_layout(fig, title, 'scatter')

        # Axis titles
        fig.update_xaxes(title_text=x_column.replace('_', ' ').replace('.', ' \u2013 '))
        fig.update_yaxes(
            title_text=y_column.replace('_', ' ').replace('.', ' \u2013 '),
            type='linear', autorange=True,
        )

        metadata = {"x_column": x_column, "y_column": y_column, "size_column": size_column}
        chart_data = _save_chart(fig, "scatter", title, metadata)
        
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
        df = df.copy()
        df[column] = _coerce_numeric(df[column])
        df = df.dropna(subset=[column])

        fig = px.histogram(
            df, x=column, nbins=bins,
            color=color_column if color_column and color_column in df.columns else None,
            title=title,
            color_discrete_sequence=COLOR_PALETTE,
        )
        fig.update_traces(
            marker=dict(line=dict(width=1, color='white'), cornerradius=4),
        )
        
        _apply_professional_layout(fig, title, 'histogram')
        fig.update_layout(bargap=0.05)

        # Axis titles
        fig.update_xaxes(title_text=column.replace('_', ' ').replace('.', ' \u2013 '))
        fig.update_yaxes(title_text='Frequency', type='linear', autorange=True)

        metadata = {"column": column, "bins": bins, "color_column": color_column}
        chart_data = _save_chart(fig, "histogram", title, metadata)
        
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
        
        _apply_professional_layout(fig, title, 'heatmap')
        
        metadata = {"numeric_columns": list(numeric_df.columns)}
        chart_data = _save_chart(fig, "heatmap", title, metadata)
        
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
        df = df.copy()
        df[y_column] = _coerce_numeric(df[y_column])
        df = df.dropna(subset=[y_column])

        fig = px.box(
            df, 
            x=x_column if x_column and x_column in df.columns else None,
            y=y_column, 
            title=title,
            points="outliers",
            color=x_column if x_column and x_column in df.columns else None,
            color_discrete_sequence=COLOR_PALETTE,
        )
        
        _apply_professional_layout(fig, title, 'box')
        fig.update_layout(showlegend=False)

        # Axis titles
        if x_column and x_column in df.columns:
            fig.update_xaxes(title_text=x_column.replace('_', ' ').replace('.', ' \u2013 '))
        fig.update_yaxes(
            title_text=y_column.replace('_', ' ').replace('.', ' \u2013 '),
            type='linear', autorange=True,
        )

        metadata = {"y_column": y_column, "x_column": x_column}
        chart_data = _save_chart(fig, "box", title, metadata)
        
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
