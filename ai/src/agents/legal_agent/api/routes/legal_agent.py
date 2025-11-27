# ai/src/agents/legal_agent/api/routes/legal_agent.py
import os
from fastapi.responses import FileResponse
from fastapi import APIRouter, HTTPException
import uuid

from ...services.agent import build_agent, run_agent
from ..schemas.legal_agent import SessionCreateRequest, ChatRequest
from ...utils.logger import log

router = APIRouter(prefix="/api/legal-agent", tags=["Legal Agent"])

# Store agents per user (in-memory for now, can be improved later)
user_agents = {}


@router.post("/session")
async def create_session(request: SessionCreateRequest):
    """ Initialize a new session for a user """
    try:
        user_id = request.user_id

        # Build agent for this user if not exists
        if user_id not in user_agents:
            user_agents[user_id] = build_agent(user_id)
            log.info(f"Created new agent for user: {user_id}")

        # Generate unique session ID
        session_id = f"{user_id}_{uuid.uuid4()}"

        return {
            "session_id": session_id,
            "user_id": user_id,
            "message": "Session created successfully"
        }

    except Exception as e:
        log.exception(f"Failed to create session: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/chat/{session_id}")
async def chat(session_id: str, request: ChatRequest):
    """
    Chat within an existing session.

    Maintains conversation history in the database.
    """
    try:
        message = request.message

        # Extract user_id from session_id
        user_id = session_id.split("_")[0]

        # Get or create agent for this user
        if user_id not in user_agents:
            user_agents[user_id] = build_agent(user_id)
            log.info(f"Created agent for user: {user_id}")

        agent = user_agents[user_id]

        # Run agent with chat history
        result = await run_agent(agent, message, session_id)

        if "error" in result:
            raise HTTPException(status_code=500, detail=result["error"])

        return result

    except Exception as e:
        log.exception(f"Chat failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/download/{filename}")
async def download_document(filename: str):
    """ Download a generated legal document """
    try:
        # Define output directory (make it configurable later)
        output_dir = "./outputs"  # For development
        file_path = os.path.join(output_dir, filename)

        # Check if file exists
        if not os.path.exists(file_path):
            raise HTTPException(status_code=404, detail="File not found")

        log.info(f"Serving file: {file_path}")

        return FileResponse(
            path=file_path,
            filename=filename,
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )

    except Exception as e:
        log.exception(f"Failed to serve file: {e}")
        raise HTTPException(status_code=500, detail=str(e))
