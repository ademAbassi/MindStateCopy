import os
import re
import uuid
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
from sqlalchemy.orm import Session
import plotly.io as pio

log = logging.getLogger("insight_agent")

# ---------------- Kaleido default settings ----------------
pio.kaleido.scope.default_format = "png"
pio.kaleido.scope.default_width = 1400
pio.kaleido.scope.default_height = 800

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

def truncate_text(text: str, max_len: int = 60) -> str:
    """Tronque le texte trop long pour la table Plotly"""
    if len(text) <= max_len:
        return text
    return text[:max_len-3] + "..."

# ---------------- Session ----------------

def initialize_session() -> str:
    return str(uuid.uuid4())

# ---------------- Web Search ----------------

async def web_search_tool(query: str) -> str:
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
    fig = make_subplots(
        rows=1, cols=2,
        specs=[[{"type":"polar"}, {"type":"table"}]],
        subplot_titles=("Radar SWOT", "SWOT Détails")
    )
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
            [truncate_text(c.name) for c in competitors],
            [truncate_text(", ".join(c.strengths)) for c in competitors],
            [truncate_text(", ".join(c.weaknesses)) for c in competitors],
            [truncate_text(", ".join(data.market_opportunities))]*len(competitors),
            [truncate_text(", ".join(data.market_risks))]*len(competitors)
        ], fill_color='lavender', align='left')
    )
    fig.add_trace(swot_table, row=1, col=2)

    fig.update_layout(
        title="Analyse SWOT des concurrents",
        showlegend=True,
        width=1400,
        height=800
    )
    return fig

def plot_to_image(fig: go.Figure) -> str:
    buf = io.BytesIO()
    fig.write_image(buf, format="png", engine="kaleido")  # explicit engine
    buf.seek(0)
    return base64.b64encode(buf.read()).decode("utf-8")

# ---------------- PDF Report ----------------

def sanitize_for_pdf(text: str) -> str:
    text = re.sub(r'[^\x20-\x7E\n]', '?', text)
    text = re.sub(r'\n+', '\n', text)
    return text

def create_report(text_sections: dict, swot_img_base64: str | None, filename="rapport.pdf") -> str:
    pdf_dir = os.path.join(os.getcwd(), "reports")
    os.makedirs(pdf_dir, exist_ok=True)
    pdf_path = os.path.join(pdf_dir, filename)

    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Arial", "B", 16)
    pdf.multi_cell(0, 10, sanitize_for_pdf("Rapport d'analyse de marché\n\n"))
    pdf.set_font("Arial", "", 12)
    for title, content in text_sections.items():
        pdf.set_font("Arial", "B", 14)
        pdf.multi_cell(0, 8, sanitize_for_pdf(title))
        pdf.set_font("Arial", "", 12)
        pdf.multi_cell(0, 6, sanitize_for_pdf(content))
        pdf.ln(5)
    if swot_img_base64:
        swot_img_bytes = base64.b64decode(swot_img_base64)
        temp_img_path = os.path.join(pdf_dir, "swot_temp.png")
        with open(temp_img_path, "wb") as f:
            f.write(swot_img_bytes)
        pdf.image(temp_img_path, w=150)
        os.remove(temp_img_path)
    pdf.output(pdf_path)
    return pdf_path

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
    pdf_path = create_report(
        text_sections, img_base64,
        filename=f"insight_report_{uuid.uuid4().hex[:8]}.pdf"
    )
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

    if task_type in ["CONCURRENT", "MARCHE"]:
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

# ---------------- Process User Message ----------------

async def process_user_message(session_id: str, question: str, db: Session) -> str:
    # Ici tu peux sauvegarder le chat dans la DB si nécessaire
    return await run_insight_agent(question)
