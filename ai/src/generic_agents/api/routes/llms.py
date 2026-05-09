# ai/src/generic_agents/api/routes/llms.py
import logging

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.generic_agents.api.schema.llms import DefaultModelIn
from ai.src.platform_core.db.models import DefaultModelSetting, PlatformFeatureAccess, UserModel

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/llms", tags=["LLMs"])

AVAILABLE_MODELS = [
    # ── MindState AI (branded, toujours en tête) ──
    "Qwen/Qwen3.5-397B-A17B-fast",              # MindState AI Nova
    "Qwen/Qwen3-235B-A22B-Thinking-2507",       # MindState AI Apex
    "Qwen/Qwen3-30B-A3B-Instruct-2507",         # MindState AI Swift
    "mindstate-ai/education",                   # MindState AI Education (alias → Apex)
    "mindstate-ai/pro",                         # MindState AI Pro (alias → MiniMax-M2.7-highspeed)
    # ── OpenAI ──
    "gpt-5.2",
    "gpt-5.4",
    "gpt-5.5",
    # ── Anthropic Claude ──
    "claude-opus-4-6",
    # ── xAI Grok ──
    "grok-4-1-fast-reasoning",
    # ── Autres Nebius Token Factory (open-source) ──
    "deepseek-ai/DeepSeek-V3.2",
    "deepseek-ai/DeepSeek-R1-0528",
    "MiniMaxAI/MiniMax-M2.5",
    "moonshotai/Kimi-K2.5",
    "nvidia/Llama-3_1-Nemotron-Ultra-253B-v1",
]

# MindState AI branded models (available on all plans) — ordre d'affichage
MINDSTATE_MODELS = [
    "Qwen/Qwen3.5-397B-A17B-fast",              # Nova
    "Qwen/Qwen3-235B-A22B-Thinking-2507",       # Apex
    "Qwen/Qwen3-30B-A3B-Instruct-2507",         # Swift
    "mindstate-ai/education",                   # Education
    "mindstate-ai/pro",                         # Pro
]

# Display names for MindState AI models
MINDSTATE_MODEL_NAMES = {
    "Qwen/Qwen3.5-397B-A17B-fast": "MindState AI Nova",
    "Qwen/Qwen3-235B-A22B-Thinking-2507": "MindState AI Apex",
    "Qwen/Qwen3-30B-A3B-Instruct-2507": "MindState AI Swift",
    "mindstate-ai/education": "MindState AI Education",
    "mindstate-ai/pro": "MindState AI Pro",
}

HARDCODED_FALLBACK = "Qwen/Qwen3-30B-A3B-Instruct-2507"


def _model_entries(models: list[str]) -> list[dict]:
    result = []
    for m in models:
        entry = {"id": m, "name": MINDSTATE_MODEL_NAMES.get(m, m)}
        if m in MINDSTATE_MODELS:
            entry["provider"] = "mindstate"
        result.append(entry)
    return result

def _get_user_plan(request: Request) -> str | None:
    """Extract user plan from token introspection data."""
    try:
        user = request.state.user or {}
        return user.get("plan")
    except AttributeError:
        return None

def _get_user_roles(request: Request) -> set:
    """Extract user roles from token introspection data."""
    try:
        user = request.state.user or {}
        roles = set(user.get("realm_access", {}).get("roles", []) or [])
        roles.update(user.get("roles", []) or [])
        return roles
    except AttributeError:
        return set()


def _allowed_model_ids_for_user(user_id: str | None, db: Session) -> list[str]:
    if not user_id:
        return []
    rows = db.execute(
        select(PlatformFeatureAccess.resource_id).where(
            PlatformFeatureAccess.user_id == user_id,
            PlatformFeatureAccess.feature_key == "llm_model",
        )
    ).scalars().all()
    allowed = [model_id for model_id in rows if model_id in AVAILABLE_MODELS]
    return sorted(set(allowed), key=AVAILABLE_MODELS.index)


def _models_for_request_user(request: Request, db: Session) -> list[str]:
    plan = _get_user_plan(request)
    roles = _get_user_roles(request)
    is_super_admin = "super_admin" in roles

    # Check if user is @mindstate.tech team
    user = getattr(request.state, "user", {}) or {}
    user_email = user.get("email", "")
    user_id = user.get("user_id") or user.get("sub")
    is_mindstate_team = isinstance(user_email, str) and user_email.endswith("@mindstate.tech")

    allowed_models = _allowed_model_ids_for_user(user_id, db)
    if allowed_models and not is_super_admin:
        return allowed_models

    # Super admins keep the full model list. MindState team keeps it too unless
    # a super admin explicitly assigned a narrower list above.
    if is_super_admin or is_mindstate_team:
        return AVAILABLE_MODELS

    if not plan:
        return AVAILABLE_MODELS

    if plan == "enterprise":
        return AVAILABLE_MODELS

    if plan in ("starter", "pro"):
        return MINDSTATE_MODELS

    return MINDSTATE_MODELS


@router.get("")
def list_models(request: Request, db: Session = Depends(get_db)):
    return {"models": _model_entries(_models_for_request_user(request, db))}


@router.get("/default")
def get_default_model(scope: str = "global", scope_id: str = "global", db: Session = Depends(get_db)):
    record = db.execute(
        select(DefaultModelSetting).where(
            DefaultModelSetting.scope == "global",
            DefaultModelSetting.scope_id == "global",
        )
    ).scalar_one_or_none()
    model = record.model if record else HARDCODED_FALLBACK
    return {"model": model, "scope": scope, "scope_id": scope_id}


@router.post("/default")
def set_default_model(payload: DefaultModelIn, db: Session = Depends(get_db)):
    if not payload.model:
        raise HTTPException(400, "model is required")
    if not payload.scope or not payload.scope_id:
        raise HTTPException(400, "scope and scope_id are required")

    try:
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
    except SQLAlchemyError as e:
        db.rollback()
        logger.exception(
            "[LLMS] set_default_model DB error scope=%s scope_id=%s model=%s: %s",
            payload.scope, payload.scope_id, payload.model, e,
        )
        raise HTTPException(500, f"Failed to persist default model: {e.__class__.__name__}")

    # Pydantic v1/v2 compatible dump
    applied = payload.model_dump() if hasattr(payload, "model_dump") else payload.dict()
    return {"ok": True, "applied": applied}


@router.get("/default/effective")
def get_effective_default_for_user(user_id: str, db: Session = Depends(get_db)):
    """
    Resolve effective LLM for a user with priority:
    user -> user's default workspace -> user's client -> global -> HARDCODED_FALLBACK
    Returns model and source information.
    """
    if not user_id:
        raise HTTPException(status_code=400, detail="user_id is required")

    allowed_models = _allowed_model_ids_for_user(user_id, db)

    def allowed_or_first(model: str):
        if not allowed_models or model in allowed_models:
            return model
        return allowed_models[0]

    # 1) try to load user — but do NOT 404 if missing: a Keycloak user might not
    # yet be synced into the platform users table. We still want to resolve a
    # default model for them (global override or hardcoded fallback).
    try:
        user = db.execute(select(UserModel).where(UserModel.id == user_id)).scalar_one_or_none()
    except SQLAlchemyError as e:
        logger.warning("[LLMS] get_effective: failed to load user %s: %s", user_id, e)
        user = None

    # helper to look up a scope row
    def lookup(scope: str, scope_id: str):
        return db.execute(
            select(DefaultModelSetting).where(
                DefaultModelSetting.scope == scope,
                DefaultModelSetting.scope_id == scope_id,
            )
        ).scalar_one_or_none()

    # 2) user override
    rec = lookup("user", user_id)
    if rec:
        return {"model": allowed_or_first(rec.model), "source": "user", "scope": "user", "scope_id": user_id}

    # 3) workspace override (only the user's default workspace)
    # if user.default_workspace_id:
    #     rec = lookup("workspace", user.default_workspace_id)
    #     if rec:
    #         return {
    #             "model": rec.model,
    #             "source": "workspace",
    #             "scope": "workspace",
    #             "scope_id": user.default_workspace_id,
    #         }

    # 4) client override
    # if user.client_id:
    #     rec = lookup("client", user.client_id)
    #     if rec:
    #         return {
    #             "model": rec.model,
    #             "source": "client",
    #             "scope": "client",
    #             "scope_id": user.client_id,
    #         }

    # 5) global override
    rec = lookup("global", "global")
    if rec:
        return {"model": allowed_or_first(rec.model), "source": "global", "scope": "global", "scope_id": "global"}

    # 6) fallback
    return {"model": allowed_or_first(HARDCODED_FALLBACK), "source": "fallback", "scope": None, "scope_id": None}
