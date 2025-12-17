# ai/src/agents/insight_agent/agent.py

import os
import re
import asyncio
import logging
import io
import base64
from openai import OpenAI
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field
from plotly.subplots import make_subplots
import plotly.graph_objects as go
from fpdf import FPDF
from .prompt import SYSTEM_PROMPT
import textwrap

log = logging.getLogger("insight_agent")

# ---------------- Structured Output Models ----------------

class Competitor(BaseModel):
    name: str
    strengths: list[str] = Field(default_factory=list)
    weaknesses: list[str] = Field(default_factory=list)
    score_innovation: int | None = None
    score_price: int | None = None
    score_market_presence: int | None = None

class CompetitorAnalysis(BaseModel):
    competitors: list[Competitor] = Field(default_factory=list)
    market_opportunities: list[str] = Field(default_factory=list)
    market_risks: list[str] = Field(default_factory=list)

# ---------------- Utility ----------------

def get_openai_client() -> OpenAI:
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY not set")
    return OpenAI(api_key=api_key)

def clean_markdown(text: str) -> str:
    text = text.strip()
    text = re.sub(r"\r\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    text = re.sub(r"\n?-{3,}\n?", "\n", text)
    text = re.sub(r"\n-(\S)", r"\n- \1", text)
    text = re.sub(r"^###\s*", "## ", text, flags=re.MULTILINE)
    return text.strip()

# ---------------- Web Search ----------------

async def web_search_tool(query: str) -> str:
    """
    Recherche web approfondie via OpenAI + résumé.
    """
    client = get_openai_client()
    results_content = []
    for _ in range(3):
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role":"user","content":f"Recherche web approfondie pour : {query}. Fournis un résumé détaillé."}],
            temperature=0,
            max_tokens=800
        )
        text = response.choices[0].message.content
        results_content.append(clean_markdown(text))
    return "\n\n".join(results_content)

# ---------------- Structured Analysis ----------------

async def competitor_structured_analysis(web_content: str) -> CompetitorAnalysis:
    llm = ChatOpenAI(model="gpt-4.1-mini", temperature=0.2)
    structured_llm = llm.with_structured_output(CompetitorAnalysis)
    prompt = f"""
    Analyse le contenu suivant et retourne un JSON structuré :
    - Liste des concurrents
    - Forces et faiblesses
    - Scores : innovation, prix, présence (1-5)
    - Opportunités et risques de marché
    Contenu:
    {web_content}
    """
    return structured_llm.invoke(prompt)

# ---------------- Visualisation ----------------

def generate_swot_plot(data: CompetitorAnalysis) -> go.Figure | None:
    competitors = data.competitors
    if not competitors:
        return None
    categories = ["Innovation", "Prix", "Présence"]
    fig = make_subplots(rows=1, cols=2,
                        specs=[[{"type":"polar"}, {"type":"table"}]],
                        subplot_titles=("Radar SWOT", "SWOT Détails"))
    for c in competitors:
        fig.add_trace(go.Scatterpolar(
            r=[c.score_innovation or 0, c.score_price or 0, c.score_market_presence or 0],
            theta=categories,
            fill='toself',
            name=c.name
        ), row=1, col=1)
    swot_table = go.Table(
        header=dict(values=["Concurrent","Forces","Faiblesses","Opportunités","Risques"],
                    fill_color='paleturquoise', align='left'),
        cells=dict(values=[
            [c.name for c in competitors],
            [", ".join(c.strengths) for c in competitors],
            [", ".join(c.weaknesses) for c in competitors],
            [", ".join(data.market_opportunities)]*len(competitors),
            [", ".join(data.market_risks)]*len(competitors)
        ], fill_color='lavender', align='left')
    )
    fig.add_trace(swot_table, row=1, col=2)
    fig.update_layout(title="Analyse SWOT des concurrents", showlegend=True)
    return fig

def plot_to_image(fig: go.Figure) -> str:
    buf = io.BytesIO()
    fig.write_image(buf, format="png")
    buf.seek(0)
    img_base64 = base64.b64encode(buf.read()).decode("utf-8")
    return img_base64

# ---------------- PDF Report ----------------

def split_long_text(text: str, width=80) -> str:
    return "\n".join(textwrap.wrap(text, width=width))

def create_report(text_sections: dict, swot_img_base64: str | None = None, filename="rapport.pdf") -> str:
    pdf = FPDF()
    pdf.add_page()

    # Police Unicode pour éviter les caractères spéciaux
    pdf.add_font("DejaVu", "", "DejaVuSans.ttf", uni=True)
    pdf.set_font("DejaVu", "B", 16)
    pdf.multi_cell(0, 10, "Rapport d'analyse de marché\n\n")

    for title, content in text_sections.items():
        pdf.set_font("DejaVu", "B", 14)
        pdf.multi_cell(0, 8, split_long_text(title, 80))
        pdf.set_font("DejaVu", "", 12)
        pdf.multi_cell(0, 6, split_long_text(content, 90))
        pdf.ln(5)

    if swot_img_base64:
        img_bytes = base64.b64decode(swot_img_base64)
        temp_img_path = "swot_temp.png"
        with open(temp_img_path, "wb") as f:
            f.write(img_bytes)
        # Largeur max = page width - marges
        pdf.image(temp_img_path, x=10, w=pdf.w - 20)
        os.remove(temp_img_path)

    pdf.output(filename)
    return filename

# ---------------- Run Agent ----------------

async def market_and_competitor_analysis_tool(web_content: str) -> tuple[str, str]:
    structured = await competitor_structured_analysis(web_content)
    fig = generate_swot_plot(structured)
    img_base64 = plot_to_image(fig) if fig else None

    text_sections = {
        "Opportunités de Marché": "\n".join(f"- {o}" for o in structured.market_opportunities),
        "Risques de Marché": "\n".join(f"- {r}" for r in structured.market_risks),
        "Synthèse": "Analyse basée sur les recherches web approfondies."
    }

    pdf_path = create_report(text_sections, img_base64)
    summary_text = "\n".join([f"{k}:\n{v}" for k, v in text_sections.items()])
    return pdf_path, summary_text

async def generate_report_for_question(question: str) -> tuple[str, str]:
    web_content = await web_search_tool(question)
    return await market_and_competitor_analysis_tool(web_content)

async def run_insight_agent(question: str) -> str:
    client = get_openai_client()
    try:
        detection_prompt = f"""
        La requête utilisateur est : "{question}".
        Indique si c'est une analyse des concurrents, analyse du marché, résumé web ou autre.
        Répond par : CONCURRENT, MARCHE, WEB ou DIRECT.
        """
        detection_resp = client.chat.completions.create(
            model="gpt-4.1-mini",
            messages=[{"role":"user","content":detection_prompt}],
            temperature=0
        )
        task_type = detection_resp.choices[0].message.content.strip().upper()
    except Exception:
        task_type = "DIRECT"
    log.info(f"Detected task type: {task_type}")

    if task_type in ["CONCURRENT","MARCHE"]:
        pdf_path, summary = await generate_report_for_question(question)
        return summary

    def call_llm():
        response = client.chat.completions.create(
            model="gpt-4.1-mini",
            messages=[{"role":"system","content":SYSTEM_PROMPT},
                      {"role":"user","content":question}],
            temperature=0.1, max_tokens=800
        )
        return clean_markdown(response.choices[0].message.content)

    return await asyncio.to_thread(call_llm)
