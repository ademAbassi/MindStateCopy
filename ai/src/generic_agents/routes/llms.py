# ai/src/generic_agents/routes/llms.py
"""LLM settings routes."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import DefaultModelSetting

router = APIRouter(prefix="/llms", tags=["LLMs"])

AVAILABLE_MODELS = [
    "gpt-4o-mini",
    "gpt-4o",
    "gpt-4.1",
    "gpt-5-mini",
    "gpt-5",
    "gpt-5.1"
]


class DefaultModelIn(BaseModel):
    scope: str           # "agent" | "workspace" | "global"
    scope_id: str
    model: str


@router.get("")
def list_models():
    return {"models": AVAILABLE_MODELS}


@router.get("/default")
def get_default_model(scope: str = "global", scope_id: str = "global", db: Session = Depends(get_db)):
    record = db.execute(
        select(DefaultModelSetting).where(
            DefaultModelSetting.scope == scope,
            DefaultModelSetting.scope_id == scope_id,
        )
    ).scalar_one_or_none()
    model = record.model if record else "gpt-4o-mini"
    return {"model": model, "scope": scope, "scope_id": scope_id}


@router.post("/default")
def set_default_model(payload: DefaultModelIn, db: Session = Depends(get_db)):
    if payload.model not in AVAILABLE_MODELS:
        raise HTTPException(400, "Unknown model")

    record = db.execute(
        select(DefaultModelSetting).where(
            DefaultModelSetting.scope == payload.scope,
            DefaultModelSetting.scope_id == payload.scope_id,
        )
    ).scalar_one_or_none()

    if record:
        record.model = payload.model
    else:
        record = DefaultModelSetting(
            scope=payload.scope,
            scope_id=payload.scope_id,
            model=payload.model,
        )
        db.add(record)

    db.commit()
    return {"ok": True, "applied": payload.dict()}