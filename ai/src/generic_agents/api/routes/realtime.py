# ai/src/generic_agents/api/routes/realtime.py
from fastapi import APIRouter, Depends, Form, HTTPException, WebSocket, WebSocketDisconnect, Query
from sqlalchemy.orm import Session
from typing import Optional

from ...db.models import Conversation
from ...services import agent_service
from ...services.realtime_service import run_realtime_session
from ...utils.logger import log

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import Agent
from ai.src.platform_core.services import workspace_service
from ai.src.platform_core.services.title_service import generate_conversation_title


router = APIRouter(prefix="/agents", tags=["Realtime Voice Chat"])


@router.post("/{agent_id}/realtime/start")
async def start_realtime_conversation(
    agent_id: str,
    user_id: str = Form(...),
    conversation_id: Optional[str] = Form(None),
    workspace_id: Optional[str] = Form(None),
    enable_workspace_files: Optional[bool] = Form(False),
    enable_github_mcp: Optional[bool] = Form(False),
    enable_outlook_mcp: Optional[bool] = Form(False),
    enable_teams_mcp: Optional[bool] = Form(False),
    enable_sharepoint_mcp: Optional[bool] = Form(False),
    github_repo_url: Optional[str] = Form(None),
    db: Session = Depends(get_db),
):
    """
    Create a new Conversation row for a realtime voice session,
    or reuse an existing one if conversation_id is provided.

    This mirrors the first half of ``POST /{agent_id}/chat`` — it creates
    the workspace, agent, and conversation records so that the WebSocket
    handler can look them up.

    Returns the ``conversation_id`` for the frontend to open the WebSocket.
    """
    try:
        log.info(
            f"[REALTIME] Starting realtime session — "
            f"Agent: {agent_id}, User: {user_id}, Conv: {conversation_id}"
        )

        # 0. Reuse existing conversation if provided
        if conversation_id:
            existing = db.get(Conversation, conversation_id)
            if existing and existing.user_id == user_id:
                log.info(f"[REALTIME] Existing conversation reused: {existing.id}")
                return {
                    "conversation_id": existing.id,
                    "agent_id": existing.agent_id,
                    "workspace_id": existing.workspace_id,
                }

        # 1. Ensure workspace
        workspace_id = workspace_id if workspace_id else None
        workspace = workspace_service.ensure_workspace(
            db, workspace_id, user_id, "Voice conversation"
        )

        # 2. Ensure agent
        agent = agent_service.ensure_agent(db, agent_id, workspace.id, user_id)

        # 3. Create conversation
        conversation = Conversation(
            user_id=user_id,
            client_id="mindstate",
            workspace_id=workspace.id,
            agent_id=str(agent.id),
            title=generate_conversation_title("Voice conversation"),
            enable_workspace_files=enable_workspace_files,
            enable_github_mcp=enable_github_mcp,
            enable_outlook_mcp=enable_outlook_mcp,
            enable_teams_mcp=enable_teams_mcp,
            enable_sharepoint_mcp=enable_sharepoint_mcp,
            github_repo_url=github_repo_url,
        )
        db.add(conversation)
        db.commit()
        db.refresh(conversation)

        log.info(f"[REALTIME] Conversation created: {conversation.id}")

        return {
            "conversation_id": conversation.id,
            "agent_id": agent.id,
            "workspace_id": workspace.id,
        }

    except Exception as e:
        log.error(f"[REALTIME] Failed to start session: {e}")
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to start realtime session: {e}")



@router.websocket("/{agent_id}/realtime/{conversation_id}")
async def realtime_voice_chat(
    websocket: WebSocket,
    agent_id: str,
    conversation_id: str,
    user_id: str = Query(...),
    model: str = Query("gpt-4o-realtime-preview"),
    enable_web_search: bool = Query(False),
    enable_code_interpreter: bool = Query(False),
    enable_workspace_files: bool = Query(False),
    enable_github_mcp: bool = Query(False),
    enable_outlook_mcp: bool = Query(False),
    enable_teams_mcp: bool = Query(False),
    enable_sharepoint_mcp: bool = Query(False),
):
    """
    Bidirectional WebSocket relay for realtime voice chat.

    The frontend opens this after calling ``POST .../realtime/start``.
    Tool flags are passed as query parameters (same flags as text chat).

    Protocol:
      - Client sends binary frames (PCM16 audio at 24kHz)
      - Client sends text frames for control events (commit, etc.)
      - Server sends text frames (JSON events from OpenAI)
    """
    await websocket.accept()

    # --- Validate conversation + ownership ---
    db: Session = next(get_db())
    try:
        conversation = db.get(Conversation, conversation_id)
        if not conversation:
            await websocket.send_json({"type": "error", "error": "Conversation not found"})
            await websocket.close(code=4004, reason="Conversation not found")
            return

        if conversation.user_id != user_id:
            await websocket.send_json({"type": "error", "error": "Unauthorized"})
            await websocket.close(code=4003, reason="Unauthorized")
            return

        # Fetch agent for system prompt
        agent = db.get(Agent, int(conversation.agent_id))
        if not agent:
            await websocket.send_json({"type": "error", "error": "Agent not found"})
            await websocket.close(code=4004, reason="Agent not found")
            return

        agent_base_prompt = agent.base_prompt or ""

    finally:
        db.close()

    # --- Build tool flags dict (same shape used by text chat) ---
    enabled_tools = {
        "enable_web_search": enable_web_search,
        "enable_code_interpreter": enable_code_interpreter,
        "enable_workspace_files": enable_workspace_files,
        "enable_github_mcp": enable_github_mcp,
        "enable_outlook_mcp": enable_outlook_mcp,
        "enable_teams_mcp": enable_teams_mcp,
        "enable_sharepoint_mcp": enable_sharepoint_mcp,
    }

    log.info(
        f"[REALTIME] WebSocket connected — "
        f"conversation={conversation_id}, agent={agent_id}, tools={enabled_tools}"
    )

    # --- Run the relay ---
    try:
        await run_realtime_session(
            client_ws=websocket,
            conversation_id=conversation_id,
            agent_base_prompt=agent_base_prompt,
            model_name=model,
            enabled_tools=enabled_tools,
        )
    except WebSocketDisconnect:
        log.info(f"[REALTIME] Client disconnected — conversation={conversation_id}")
    except Exception as e:
        log.error(f"[REALTIME] WebSocket error — conversation={conversation_id}: {e}")
    finally:
        log.info(f"[REALTIME] Session ended — conversation={conversation_id}")
