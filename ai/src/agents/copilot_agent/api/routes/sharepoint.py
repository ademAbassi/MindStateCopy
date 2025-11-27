from fastapi import APIRouter, HTTPException
from ai.src.agents.copilot_agent.services.agent import CopilotAgent
from ai.src.agents.copilot_agent.api.schemas.sharepoint_schema import (
    CopilotRequest,
    CopilotResponse,
    Message
)

router = APIRouter(
    prefix="/api/copilot",
    tags=["Microsoft 365 Copilot Agent"]
)

@router.post("/run", response_model=CopilotResponse)
def run_copilot(request: CopilotRequest):

    if not request.query:
        raise HTTPException(status_code=400, detail="Missing query.")

    if not request.credentials:
        raise HTTPException(status_code=400, detail="Missing credentials.")

    # Create a new clean agent for every request
    agent = CopilotAgent()
    agent.credentials = request.credentials

    result = agent.run(request.query)

    return CopilotResponse(
        answer=result["answer"],
        messages=[
            Message(
                role=msg.type,
                content=msg.content
            ) for msg in result["messages"]
        ]
    )

#to be linked to create a new chat
@router.post("/reset")
def reset_copilot_agent():
    global agent
    agent = CopilotAgent()
    return {"status": "reset", "message": "Agent memory cleared."}