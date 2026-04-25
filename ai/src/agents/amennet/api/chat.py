"""Chat endpoint — SSE streaming of orchestrator events."""
from __future__ import annotations
import json
import asyncio
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse

from ..core.auth import require_user
from ..ai.orchestrator import orchestrator
from ..ai.memory import memory


router = APIRouter(prefix="/api/amennet/chat", tags=["amennet-chat"])


class ChatRequest(BaseModel):
    message: str
    proactive_events: list[dict] | None = None


@router.post("/stream")
async def stream_chat(req: ChatRequest, user=Depends(require_user)):
    async def event_generator():
        try:
            async for event in orchestrator.stream_chat(
                user_id=user["user_id"],
                session_id=user["session_id"],
                user_message=req.message,
                proactive_events=req.proactive_events,
            ):
                yield {"event": event["type"], "data": json.dumps(event["data"], ensure_ascii=False, default=str)}
                await asyncio.sleep(0)
        except Exception as e:
            yield {"event": "error", "data": json.dumps({"message": str(e)})}

    return EventSourceResponse(event_generator())


@router.get("/history")
def history(user=Depends(require_user)):
    return {"messages": memory.get(user["session_id"])}


@router.delete("/history")
def clear(user=Depends(require_user)):
    memory.clear(user["session_id"])
    return {"cleared": True}
