from fastapi import APIRouter
from ai.src.agents.copilot_agent.services.agent import CopilotAgent
from fastapi import Body

router = APIRouter(prefix="/api/documents", tags=["Document Insight Agent"])
agent = CopilotAgent()

@router.post("/run")
def run_copilot_agent(
    payload: dict = Body(...)
):
    """
    Run the Copilot agent with a user query and credentials.
    Expected payload:
    {
        "query": "Find the latest KYC document",
        "credentials": { "access_token": "..." }
    }
    """

    query = payload.get("query")
    credentials = payload.get("credentials")

    if not query:
        return {"error": "Missing 'query'."}

    if not credentials:
        return {"error": "Missing 'credentials'."}
    
    agent.credentials = credentials
    
    result = agent.run(query)
    return result

#to be linked to create a new chat
@router.post("/reset")
def reset_copilot_agent():
    global agent
    agent = CopilotAgent()
    return {"status": "reset", "message": "Agent memory cleared."}
