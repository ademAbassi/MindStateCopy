# ai/src/generic_agents/utils/chart_renderer.py
import re
import json
import io

import matplotlib
matplotlib.use("Agg")  # Non-interactive backend (no GUI)
import matplotlib.pyplot as plt

from .logger import log

# MindState brand colors
_PRIMARY = "#E91E84"
_PALETTE = ["#E91E84", "#36A2EB", "#FF6384", "#4BC0C0", "#FFCE56", "#9966FF", "#FF9F40", "#C9CBCF"]
_FONT = {"family": "Arial", "size": 11}
plt.rc("font", **_FONT)


# ── Public API ──────────────────────────────────────────────────────

def process_body_charts(body: str):
    """
    Scan text for ```json chart blocks, render each as a PNG,
    and replace the block with an <img> CID reference.

    Returns:
        (processed_body, chart_attachments)
        where chart_attachments is a list of dicts with 'id' and 'bytes'.
    """
    chart_blocks = _parse_chart_blocks(body)

    if not chart_blocks:
        return body, []

    attachments = []
    processed = body

    # Process in reverse so earlier positions stay valid
    for i, block in enumerate(reversed(chart_blocks)):
        idx = len(chart_blocks) - 1 - i
        chart_id = f"chart_{idx}"

        try:
            png_bytes = _render_chart(block["chart"])
        except Exception as e:
            log.info(f"[CHART] Failed to render chart {idx}: {e}")
            continue

        attachments.append({"id": chart_id, "bytes": png_bytes})

        title = block["chart"].get("title", "Chart")
        img_tag = (
            f'<img src="cid:{chart_id}" alt="{title}" '
            f'style="max-width:100%;height:auto;margin:12px 0;" />'
        )
        processed = processed[: block["start"]] + img_tag + processed[block["end"] :]

    return processed, attachments


# ── Internal helpers ────────────────────────────────────────────────

_CHART_BLOCK_RE = re.compile(
    r"```json\s*\n(\{[\s\S]*?\})\s*\n```",
    re.MULTILINE,
)


def _parse_chart_blocks(text: str):
    """Find JSON code blocks that look like chart definitions."""
    matches = []
    for m in _CHART_BLOCK_RE.finditer(text):
        try:
            data = json.loads(m.group(1))
        except json.JSONDecodeError:
            continue

        # Only treat it as a chart if it has the expected keys
        if isinstance(data, dict) and "type" in data and "data" in data:
            matches.append({
                "start": m.start(),
                "end": m.end(),
                "chart": data,
            })
    return matches


def _render_chart(chart_data: dict) -> bytes:
    """Render a single chart dict as a PNG image (bytes)."""
    chart_type = chart_data.get("type", "bar")
    title = chart_data.get("title", "")
    data = chart_data.get("data", [])

    labels = [d["label"] for d in data]
    values = [d["value"] for d in data]
    colors = [_PALETTE[i % len(_PALETTE)] for i in range(len(data))]

    # Pie / doughnut charts need different figure setup
    if chart_type in ("pie", "doughnut"):
        fig, ax = plt.subplots(figsize=(6, 6))
        wedge_props = {"edgecolor": "white", "linewidth": 2}

        wedges, texts, autotexts = ax.pie(
            values,
            labels=labels,
            colors=colors,
            autopct="%1.1f%%",
            startangle=90,
            wedgeprops=wedge_props,
            pctdistance=0.75,
        )

        # Style percentage text
        for at in autotexts:
            at.set_fontsize(11)
            at.set_fontweight("bold")
            at.set_color("white")
        for t in texts:
            t.set_fontsize(10)

        # Doughnut = pie with a white center circle
        if chart_type == "doughnut":
            centre = plt.Circle((0, 0), 0.55, fc="white")
            ax.add_artist(centre)

        ax.set_title(title, fontsize=13, fontweight="bold", pad=18, color="#1a1a1a")

    else:
        # Line / bar charts
        fig, ax = plt.subplots(figsize=(8, 4))

        if chart_type == "line":
            ax.plot(
                labels, values,
                color=_PRIMARY,
                marker="o",
                linewidth=2.5,
                markersize=7,
                markerfacecolor="white",
                markeredgewidth=2,
                markeredgecolor=_PRIMARY,
            )
            ax.fill_between(range(len(labels)), values, alpha=0.08, color=_PRIMARY)

        else:
            # bar (default)
            bars = ax.bar(labels, values, color=_PRIMARY, width=0.55, edgecolor="none")
            for bar, val in zip(bars, values):
                y_pos = bar.get_height()
                va = "bottom" if val >= 0 else "top"
                ax.text(
                    bar.get_x() + bar.get_width() / 2,
                    y_pos,
                    f"{val:g}",
                    ha="center",
                    va=va,
                    fontsize=9,
                    fontweight="bold",
                    color="#555",
                )

        ax.set_title(title, fontsize=13, fontweight="bold", pad=14, color="#1a1a1a")
        ax.grid(axis="y", alpha=0.25, linestyle="--")
        ax.spines["top"].set_visible(False)
        ax.spines["right"].set_visible(False)
        ax.spines["left"].set_alpha(0.3)
        ax.spines["bottom"].set_alpha(0.3)
        ax.tick_params(colors="#666")

    plt.tight_layout()

    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=150, bbox_inches="tight", facecolor="white")
    plt.close(fig)
    buf.seek(0)
    return buf.read()
