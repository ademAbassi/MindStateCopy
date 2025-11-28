# ai/src/agents/legal_agent/api/routes/legal_agent.py
import os
import json
from fastapi.responses import FileResponse
from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
import uuid

from ...services.agent import build_agent, run_agent
from ..schemas.legal_agent import SessionCreateRequest, ChatRequest, Message, HistoryResponse
from ...utils.logger import log
from ai.src.data.db import get_db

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


# Role mapping for message history
ROLE_MAP = {
    "human": "user",
    "ai": "assistant",
}


@router.get("/history/{session_id}", response_model=HistoryResponse)
def get_history(session_id: str, db: Session = Depends(get_db)):
    """
    Retrieve conversation history for a session.
    
    Used by frontend sidebar to display chat history.
    """
    try:
        from ...db.models import LegalAgentHistory
        
        # Fetch rows from legal_agent table
        rows = (
            db.query(LegalAgentHistory)
            .filter(LegalAgentHistory.session_id == session_id)
            .order_by(LegalAgentHistory.id.asc())
            .all()
        )

        if not rows:
            raise HTTPException(status_code=404, detail="No history found for this session.")

        messages = []

        for row in rows:
            raw = row.message

            # Parse if stored as JSON string
            if isinstance(raw, str):
                raw = json.loads(raw)

            msg_type = raw.get("type", "human")
            data = raw.get("data", {})
            content = data.get("content", "")

            mapped = {
                "role": ROLE_MAP.get(msg_type, "user"),
                "content": content,
            }

            messages.append(Message(**mapped))

        log.info(f"Retrieved {len(messages)} messages for session: {session_id}")
        
        return HistoryResponse(
            session_id=session_id,
            messages=messages
        )

    except HTTPException:
        raise
    except Exception as e:
        log.exception(f"Failed to retrieve history: {e}")
        raise HTTPException(status_code=500, detail=str(e))
