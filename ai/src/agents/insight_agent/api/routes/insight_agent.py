# ai/src/agents/insight_agent/api/routes/insight_agent.py
from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from io import BytesIO
import asyncio
import logging
import json
import pandas as pd
import altair as alt

from ai.src.data.db import get_db
from ai.src.agents.insight_agent.db.models import InsightChat
from ai.src.agents.insight_agent.api.schemas.schemas import (
    InitializeResponse,
    TalkRequest,
    TalkResponse,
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

from fastapi.responses import StreamingResponse
from io import BytesIO
import pandas as pd
import altair as alt


@router.get("/chart")
def get_chart(session_id: str):

    if session_id not in CHART_CACHE:
        raise HTTPException(status_code=404, detail="Chart not available")

    payload = CHART_CACHE[session_id]

    df = pd.DataFrame({
        "x": payload["x"],
        "y": payload["y"],
    })

    chart = (
        alt.Chart(df)
        .mark_bar()
        .encode(
            x=alt.X("x:N", title=payload["x_axis_name"]),
            y=alt.Y("y:Q", title=payload["y_axis_name"]),
            tooltip=["x:N", "y:Q"],
        )
        .properties(
            title=payload["title"],
            width=600,
            height=400,
        )
    )

    buffer = BytesIO()
    chart.save(buffer, format="png")
    buffer.seek(0)

    return StreamingResponse(
        buffer,
        media_type="image/png",
        headers={
            "Content-Disposition": "inline; filename=chart.png"
        },
    )
