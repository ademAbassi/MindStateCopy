# ai/src/agents/insight_agent/api/routes/insight_agent.py

from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from ai.src.data.db import get_db
from ai.src.agents.insight_agent.db.models import InsightChat
from ai.src.agents.insight_agent.api.schemas.schemas import (
    InitializeResponse, TalkRequest, TalkResponse
)
from ai.src.agents.insight_agent.agent import (
    initialize_session,
    process_user_message,
    generate_report_for_question
)

router = APIRouter()

# ---------------- Initialize Session ----------------
@router.post("/ai/insight/initialize", response_model=InitializeResponse)
async def initialize():
    session_id = initialize_session()
    return InitializeResponse(session_id=session_id)

# ---------------- Talk Endpoint ----------------
@router.post("/ai/insight/talk", response_model=TalkResponse)
async def talk(request: TalkRequest, db: Session = Depends(get_db)):
    try:
        answer = await process_user_message(request.session_id, request.question, db)
        return TalkResponse(answer=answer)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ---------------- Report Endpoint ----------------
@router.post("/ai/insight/report")
async def report(request: TalkRequest):
    try:
        pdf_path, summary_text = await generate_report_for_question(request.question)

        # Retourner le PDF pour téléchargement
        return FileResponse(
            path=pdf_path,
            media_type='application/pdf',
            filename='Insight_Report.pdf'
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
