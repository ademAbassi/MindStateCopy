# ai/src/generic_agents/tools/chart_generator.py
"""
LangChain tool that renders a chart (line / bar / pie / scatter) as a PNG
using matplotlib locally. The agent calls this BEFORE generate_document
when it needs to embed a chart in a PDF/DOCX: take the returned URL and
drop it in the markdown as ![alt](url).
"""
import os
import uuid
from typing import List, Optional

from pydantic import BaseModel, Field
from langchain_core.tools import StructuredTool

from ..utils.logger import log

# Reuse the same output directory as document_generator so URLs work
# through the same /documents/download route.
GENERATED_FILES_DIR = os.environ.get("GENERATED_FILES_DIR", "/tmp/generated_docs")
os.makedirs(GENERATED_FILES_DIR, exist_ok=True)

_PUBLIC_AI_URL = (os.getenv("PUBLIC_AI_URL") or "").rstrip("/")

# MindState brand palette — keep charts on-brand
_BRAND_COLORS = ["#C43A92", "#F5822E", "#7C3AED", "#16A34A", "#2563EB", "#EA580C", "#0891B2", "#DC2626"]


class ChartDataPoint(BaseModel):
    label: str = Field(..., description="X-axis label (or pie slice name)")
    value: float = Field(..., description="Numeric value")


class ChartInput(BaseModel):
    chart_type: str = Field(
        ...,
        description="Chart type: 'line', 'bar', 'pie', or 'scatter'.",
    )
    title: str = Field(..., description="Chart title shown above the figure")
    data: List[ChartDataPoint] = Field(
        ...,
        description="List of {label, value} points. For pie: each slice. For bar/line: x-axis tick + y value.",
    )
    x_label: Optional[str] = Field(None, description="X-axis label (line/bar/scatter)")
    y_label: Optional[str] = Field(None, description="Y-axis label (line/bar/scatter)")


def _build_download_url(filename: str) -> str:
    path = f"/documents/download/{filename}"
    if _PUBLIC_AI_URL:
        return f"{_PUBLIC_AI_URL}{path}"
    return f"/ai{path}"


def _generate_chart(
    chart_type: str,
    title: str,
    data: List[dict],
    x_label: Optional[str] = None,
    y_label: Optional[str] = None,
) -> str:
    """Render a chart PNG and return a markdown image tag + URL."""
    import matplotlib
    matplotlib.use("Agg")  # headless
    import matplotlib.pyplot as plt

    kind = (chart_type or "bar").lower().strip()
    if kind not in ("line", "bar", "pie", "scatter"):
        kind = "bar"

    # Normalise data (accept either ChartDataPoint or raw dicts)
    points = []
    for d in data or []:
        if isinstance(d, dict):
            points.append((str(d.get("label", "")), float(d.get("value", 0))))
        else:
            points.append((str(getattr(d, "label", "")), float(getattr(d, "value", 0))))

    if not points:
        return "Erreur : aucune donnée fournie pour le graphique."

    labels = [p[0] for p in points]
    values = [p[1] for p in points]

    fig, ax = plt.subplots(figsize=(9, 5), dpi=140)
    fig.patch.set_facecolor("white")
    ax.set_facecolor("#FAFAFA")

    if kind == "line":
        ax.plot(labels, values, color=_BRAND_COLORS[0], marker="o", linewidth=2.4, markersize=7)
        ax.fill_between(range(len(labels)), values, alpha=0.12, color=_BRAND_COLORS[0])
        ax.grid(True, linestyle="--", alpha=0.4, color="#E5E5E5")
    elif kind == "bar":
        bars = ax.bar(labels, values, color=_BRAND_COLORS[: len(labels)] * (len(labels) // len(_BRAND_COLORS) + 1))
        for bar, v in zip(bars, values):
            ax.text(bar.get_x() + bar.get_width() / 2, bar.get_height(),
                    f"{v:,.2f}".rstrip("0").rstrip("."),
                    ha="center", va="bottom", fontsize=9, color="#1C1C1E")
        ax.grid(True, linestyle="--", alpha=0.4, color="#E5E5E5", axis="y")
    elif kind == "pie":
        colors = (_BRAND_COLORS * (len(labels) // len(_BRAND_COLORS) + 1))[: len(labels)]
        ax.pie(values, labels=labels, colors=colors, autopct="%1.1f%%",
               startangle=90, textprops={"fontsize": 10, "color": "#1C1C1E"},
               wedgeprops={"edgecolor": "white", "linewidth": 1.5})
        ax.axis("equal")
    elif kind == "scatter":
        ax.scatter(range(len(labels)), values, color=_BRAND_COLORS[0], s=90, alpha=0.8, edgecolors="white", linewidths=1.5)
        ax.set_xticks(range(len(labels)))
        ax.set_xticklabels(labels)
        ax.grid(True, linestyle="--", alpha=0.4, color="#E5E5E5")

    ax.set_title(title, fontsize=14, fontweight="bold", color="#1C1C1E", pad=14)
    if kind != "pie":
        if x_label:
            ax.set_xlabel(x_label, fontsize=11, color="#8C8C8C")
        if y_label:
            ax.set_ylabel(y_label, fontsize=11, color="#8C8C8C")
        for spine in ("top", "right"):
            ax.spines[spine].set_visible(False)
        for spine in ("left", "bottom"):
            ax.spines[spine].set_color("#E5E5E5")
        ax.tick_params(colors="#8C8C8C", labelsize=10)
        if len(labels) > 6:
            plt.setp(ax.get_xticklabels(), rotation=30, ha="right")

    plt.tight_layout()

    file_id = str(uuid.uuid4())[:12]
    filename = f"chart_{file_id}.png"
    filepath = os.path.join(GENERATED_FILES_DIR, filename)
    try:
        fig.savefig(filepath, dpi=140, bbox_inches="tight", facecolor="white")
        log.info(f"[CHART_GENERATOR] Saved {kind} chart → {filepath}")
    except Exception as e:
        log.error(f"[CHART_GENERATOR] Failed to save chart: {e}", exc_info=True)
        return f"Erreur lors de la création du graphique : {e}"
    finally:
        plt.close(fig)

    url = _build_download_url(filename)
    # Return a markdown snippet the agent can directly drop into a document.
    return (
        f"Graphique généré.\n\n"
        f"URL: {url}\n\n"
        f"Markdown à insérer dans le document : ![{title}]({url})"
    )


chart_generator_tool = StructuredTool.from_function(
    func=_generate_chart,
    name="generate_chart",
    description=(
        "Render a line / bar / pie / scatter chart as a PNG and return its URL. "
        "Use this tool BEFORE calling generate_document whenever the user asks "
        "for a chart, graph, visualization, plot, or trend illustration. "
        "Pass the returned URL into the document markdown as ![Title](URL) so "
        "it gets embedded in the PDF or DOCX. "
        "Do NOT describe charts as JSON or text — always call this tool and "
        "embed the produced image."
    ),
    args_schema=ChartInput,
)
