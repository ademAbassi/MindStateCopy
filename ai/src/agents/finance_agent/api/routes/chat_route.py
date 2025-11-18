import json
from fastapi import APIRouter, Depends, HTTPException, status, File, UploadFile, Query

from ai.src.agents.finance_agent.api.schemas.chat_schema import ChatResponse ,ChatRequest
from ai.src.agents.finance_agent.services.agent import FinanceBotAgent

router = APIRouter(prefix="/api/chat", tags=["Chat"])

@router.post("/chat", response_model=ChatResponse)
def agent_chat(request: ChatRequest):
    try:
        agent = FinanceBotAgent(
            file=request.file_url if request.file_url else None,
            session_id=request.session_id
        )
        raw_result = agent.run(request.user_query)
        # Map to schema (handle different tasks)
        result = {
            "kpis": raw_result["result"].get("kpis_json"),
            "summary": raw_result["result"].get("summary"),
            "pdf_url": raw_result["result"].get("pdf_url"),  # If PDF generated
            "response": raw_result["result"].get("response")
        }
        return ChatResponse(
            task=raw_result["task"],
            result=result,
            session_id=raw_result["session_id"]
        )
    except Exception as e:
        raise HTTPException(500, f"Chat failed: {str(e)}")