# ai/src/agents/bank_chat/api/routes/agent_routes.py

from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from uuid import uuid4
import base64

from ai.src.agents.bank_chat.services.agent import create_bank_agent, run_agent
from langchain_core.messages import HumanMessage
from ai.src.agents.bank_chat.services.docx_edit_service import extract_docx_text
router = APIRouter()

# In-memory session store
SESSIONS = {}


@router.post("/initialize")
def initialize_session():
    session_id = str(uuid4())

    SESSIONS[session_id] = {
        "agent": create_bank_agent(),
        "messages": []
    }

    return {"session_id": session_id}


@router.post("/talk/{session_id}")
async def talk_to_agent(
    session_id: str,
    user_input: str = Form(...),
    file: UploadFile | None = File(None)  # <-- THIS MAKES SWAGGER SHOW FILE UPLOAD
):
    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    # Convert file → base64 if provided
    file_b64 = None
    if file:
        file_bytes = await file.read()
        file_b64 = base64.b64encode(file_bytes).decode("utf-8")
        
            # Extract readable text for the LLM
        doc_text = extract_docx_text(file_bytes)

        # Prepare payload for LLM
        payload = {
            "instruction": user_input,
            "document_text": doc_text
        }
        

    session = SESSIONS[session_id]
    agent = session["agent"]
    messages = session["messages"]
    if payload:
        messages.append(HumanMessage(content=payload))
    else:
        messages.append(HumanMessage(content=user_input))

    result = run_agent(agent, messages)
    assistant_message = result["messages"][-1].content

    session["messages"] = result["messages"]

    return {
        "response": assistant_message,
        "file_received": True if file else False,
        "file_base64_length": len(file_b64) if file else 0,
    }
