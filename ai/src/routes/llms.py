# ai/src/routes/models.py
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session
from ai.src.data.models import OpenAIUsage  # reuse session; add your own persistence model for settings
#from ...main import get_db  # or expose get_db via a shared module

router = APIRouter(prefix="/llms", tags=["LLMs"])

AVAILABLE_MODELS = [
    "gpt-4.1",
    "gpt-4o-mini",
    "gpt-4o",
    "o3-mini",
    "text-embedding-3-small"
]

class DefaultModelIn(BaseModel):
    scope: str           # "agent" | "workspace"
    scope_id: str
    model: str

@router.get("")
def list_models():
    return {"models": AVAILABLE_MODELS}

@router.get("/default")
def list_models():
    return {"model": "gpt-4.1"}

# Admin endpoint : set default model
@router.post("/default")
def set_default_model(payload: DefaultModelIn): #, db: Session = Depends(get_db)):
    if payload.model not in AVAILABLE_MODELS:
        raise HTTPException(400, "Unknown model")
    # TODO: persist in your settings table; for now return echo
    return {"ok": True, "applied": payload.dict()}
