#ai\src\agents\bank_chat\api\routes\agent_routes.py
from fastapi import APIRouter, Request, HTTPException
from uuid import uuid4

from ai.src.agents.bank_chat.services.agent import create_bank_agent, run_agent
from langchain_core.messages import HumanMessage

router = APIRouter()

# In-memory session store
SESSIONS = {}


@router.post("/initialize")
def initialize_session():
    session_id = str(uuid4())

    # Create agent + empty message history
    SESSIONS[session_id] = {
        "agent": create_bank_agent(),
        "messages": []
    }

    return {"session_id": session_id}


@router.post("/talk/{session_id}")
def talk_to_agent(session_id: str, body: dict):
    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    user_input = body.get("user_input")
    if not user_input:
        raise HTTPException(status_code=400, detail="Missing user_input")
    file_b64 = body.get("file_base64")

    if file_b64:
        # Attach the file to the message so the LLM can see it
        user_input = user_input + f"\n\nFILE_BASE64:\n{file_b64}"

    session = SESSIONS[session_id]
    agent = session["agent"]
    messages = session["messages"]

    messages.append(HumanMessage(content=user_input))

    result = run_agent(agent, messages)

    assistant_message = result["messages"][-1].content

    session["messages"] = result["messages"]

    return {"response": assistant_message}
