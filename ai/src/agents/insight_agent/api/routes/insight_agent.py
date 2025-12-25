# ai/src/agents/insight_agent/api/routes/insight_agent.py
from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
import asyncio
import logging
import json
import pandas as pd
import altair as alt
from fastapi.responses import StreamingResponse
from io import BytesIO


from ai.src.data.db import get_db
from ai.src.agents.insight_agent.db.models import InsightChat
from ai.src.agents.insight_agent.api.schemas.schemas import (
    InitializeResponse,
    TalkRequest,
    TalkResponse, ChartSpec,
)
from ai.src.agents.insight_agent.agent import run_insight_agent

log = logging.getLogger("insight_agent")

router = APIRouter(prefix="/insight", tags=["Insight Agent"])

# cache mémoire temporaire
CHART_CACHE: dict[str, dict] = {}


@router.post("/initialize", response_model=InitializeResponse)
def initialize(db: Session = Depends(get_db)):
    chat = InsightChat(msgs=[])
    db.add(chat)
    db.commit()
    db.refresh(chat)
    return InitializeResponse(session_id=chat.session_id)


@router.post("/talk", response_model=TalkResponse)
async def talk(request: TalkRequest, db: Session = Depends(get_db)):

    chat = db.query(InsightChat).filter(
        InsightChat.session_id == request.session_id
    ).first()

    if not chat:
        raise HTTPException(status_code=404, detail="Session not found")

    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(
        None, run_insight_agent, request.question
    )

    # on stocke UNIQUEMENT le texte en DB
    chat.msgs.append({
        "question": request.question,
        "answer": result["summary"],
    })
    db.commit()

    # 🧠 stockage mémoire de la chart (PAS DB)
    if result["chart_data"]:
        CHART_CACHE[request.session_id] = result["chart_data"]

    answer = result["summary"].strip()

    # ajout du lien cliquable
    if result["chart_data"]:
        answer += (
            "\n\n"
            "==================== CHART VISUALIZATION ====================\n\n"
            f"http://127.0.0.1:8000/ai/insight/chart?session_id={request.session_id}\n"
        )

    return TalkResponse(answer=answer)


@router.get("/chart")
def get_chart(session_id: str):
    # Retrieve the data (which is a Python dict, not a JSON string)
    chart_data_dict = CHART_CACHE.get(session_id)

    if not chart_data_dict:
        raise HTTPException(status_code=404, detail="Chart data not found")

    # Reconstruct ChartSpec from cached dict
    spec = ChartSpec.model_validate(chart_data_dict)

    # =====================================================
    # 🔒 VALIDATION — UNE SEULE THÉMATIQUE PAR GRAPHE
    # =====================================================
    if not spec.theme or not spec.theme.strip():
        raise HTTPException(
            status_code=400,
            detail="Chart theme is missing"
        )

    # (préparé pour extension future)
    themes = {spec.theme}

    if len(themes) != 1:
        raise HTTPException(
            status_code=400,
            detail="Chart must represent exactly one thematic dimension"
        )

    # Validation minimale des points
    if len(spec.data_points) < 2:
        raise HTTPException(
            status_code=400,
            detail="Chart must contain at least two data points"
        )

    labels = [dp.label for dp in spec.data_points]
    if len(set(labels)) != len(labels):
        raise HTTPException(
            status_code=400,
            detail="Duplicate labels detected in chart data"
        )

    # =====================================================
    # DATAFRAME
    # =====================================================
    data_dicts = [dp.model_dump() for dp in spec.data_points]
    df = pd.DataFrame(data_dicts)

    # =====================================================
    # BASE CHART
    # =====================================================
    chart = alt.Chart(df).encode(
        x=alt.X("label:N", title=spec.x_axis_label, sort=None),
        y=alt.Y("value:Q", title=spec.y_axis_label),
        tooltip=["label", "value"]
    ).properties(
        title=spec.title,
        width=500,
        height=300
    )

    # =====================================================
    # MARKS PAR TYPE
    # =====================================================
    if spec.chart_type == "bar":
        chart = chart.mark_bar(color="#4c78a8")

    elif spec.chart_type == "line":
        chart = chart.mark_line(point=True, color="#e45756")

    elif spec.chart_type == "scatter":
        chart = chart.mark_circle(size=60)

    elif spec.chart_type == "pie":
        chart = alt.Chart(df).mark_arc().encode(
            theta=alt.Theta("value", stack=True),
            color=alt.Color("label"),
            tooltip=["label", "value"]
        ).properties(title=spec.title)

    else:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported chart type: {spec.chart_type}"
        )

    # =====================================================
    # RENDER PNG
    # =====================================================
    buffer = BytesIO()
    chart.save(buffer, format="png")
    buffer.seek(0)

    return StreamingResponse(buffer, media_type="image/png")
