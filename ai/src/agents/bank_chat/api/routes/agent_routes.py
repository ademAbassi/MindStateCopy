# ai/src/agents/bank_chat/api/routes/agent_routes.py
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from fastapi.responses import Response
from uuid import uuid4
import base64

from langchain_core.messages import HumanMessage

from ai.src.agents.bank_chat.services.agent import create_bank_agent, run_agent
from ai.src.agents.bank_chat.services.docx_edit_service import extract_docx_text
from ai.src.agents.bank_chat.services.session_context import SessionContext
from ai.src.agents.bank_chat.tools.docx_edit import set_current_session_id

router = APIRouter(prefix="/api/bank-agent", tags=["Bank Agent"])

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
    file: UploadFile | None = File(None)
):
    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Invalid session_id")

    # Set current session for tool access
    set_current_session_id(session_id)
    
    # Prepare the message content
    message_content = user_input
    
    # Handle file upload if provided
    if file:
        file_bytes = await file.read()
        file_b64 = base64.b64encode(file_bytes).decode("utf-8")
        
        # Store file in session context for tools to access
        SessionContext.set_file(session_id, file_b64)
        
        # Extract text for agent context
        doc_text = extract_docx_text(file_bytes)

        # Enhance message with document context
        message_content = f"{user_input}\n\n[Document Preview]:\n{doc_text[:1000]}..."  # Preview first 1000 chars

    # Get session data
    session = SESSIONS[session_id]
    agent = session["agent"]
    messages = session["messages"]
    
    # Add user message
    messages.append(HumanMessage(content=message_content))

    # Run agent
    result = run_agent(agent, messages)
    assistant_message = result["messages"][-1].content

    # Update session messages
    session["messages"] = result["messages"]

    # Check if an edited file was created by the tool
    edited_file_b64 = SessionContext.get(session_id, "edited_file_base64")
    
    if edited_file_b64:
        # Clear the edited file from session after retrieving
        SessionContext.set(session_id, "edited_file_base64", None)
        
        # Return edited file as downloadable response
        edited_bytes = base64.b64decode(edited_file_b64)
        return Response(
            content=edited_bytes,
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={
                "Content-Disposition": "attachment; filename=edited_document.docx",
                "X-Agent-Response": assistant_message  # Include agent message in header
            }
        )
    
    # Standard JSON response (no file editing occurred)
    return {
        "response": assistant_message,
        "file_received": file is not None,
    }
