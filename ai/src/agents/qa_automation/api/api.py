from fastapi import APIRouter
from pydantic import BaseModel
from langchain_core.messages import HumanMessage

from ai.src.agents.qa_automation.agent.llm_agent import create_qa_agent, run_agent

router = APIRouter()

# Request model
class QARequest(BaseModel):
    url: str


@router.post("/qa/run")
async def run_qa_test(payload: QARequest):
    """
    Trigger the QA Automation Agent from an HTTP API endpoint.
    """
    url = payload.url

    # Step 1: Create agent instance
    agent = create_qa_agent()

    # Step 2: Build the initial user message
    message = HumanMessage(content=f"Analyze and test this page: {url}")

    # Step 3: Invoke agent
    result = run_agent(agent, [message])

    return {"result": result}
