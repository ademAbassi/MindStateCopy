# ai/src/generic_agents/api/routes/llms.py
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.generic_agents.api.schema.llms import DefaultModelIn
from ai.src.platform_core.db.models import DefaultModelSetting, UserModel

router = APIRouter(prefix="/llms", tags=["LLMs"])

AVAILABLE_MODELS = [
    # ── MindState AI (branded, toujours en tête) ──
    "Qwen/Qwen3.5-397B-A17B-fast",              # MindState AI Nova
    "Qwen/Qwen3-235B-A22B-Thinking-2507",       # MindState AI Apex
    "Qwen/Qwen3-30B-A3B-Instruct-2507",         # MindState AI Swift
    "mindstate-ai/education",                   # MindState AI Education (alias → Apex)
    # ── OpenAI ──
    "gpt-5.2",
    "gpt-5.4",
    # ── Anthropic Claude ──
    "claude-opus-4-6",
    # ── xAI Grok ──
    "grok-4-1-fast-reasoning",
    # ── Autres Nebius Token Factory (open-source) ──
    "deepseek-ai/DeepSeek-V3.2",
    "deepseek-ai/DeepSeek-R1-0528",
    "meta-llama/Llama-3.3-70B-Instruct",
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
]

# Display names for MindState AI models
MINDSTATE_MODEL_NAMES = {
    "Qwen/Qwen3.5-397B-A17B-fast": "MindState AI Nova",
    "Qwen/Qwen3-235B-A22B-Thinking-2507": "MindState AI Apex",
    "Qwen/Qwen3-30B-A3B-Instruct-2507": "MindState AI Swift",
    "mindstate-ai/education": "MindState AI Education",
}

HARDCODED_FALLBACK = "Qwen/Qwen3-30B-A3B-Instruct-2507"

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
        roles = set(user.get("realm_access", {}).get("roles", []))
        return roles
    except AttributeError:
        return set()

@router.get("")
def list_models(request: Request):
    plan = _get_user_plan(request)
    roles = _get_user_roles(request)
    is_admin = bool({"admin", "super_admin"} & roles)

    # Check if user is @mindstate.tech team
    user = getattr(request.state, "user", {}) or {}
    user_email = user.get("email", "")
    is_mindstate_team = isinstance(user_email, str) and user_email.endswith("@mindstate.tech")

    # Admins, @mindstate.tech team, or users without a plan (legacy/internal) get all models
    if is_admin or is_mindstate_team or not plan:
        models = AVAILABLE_MODELS
    elif plan in ("starter", "pro"):
        # Starter & Pro: only MindState AI models
        models = MINDSTATE_MODELS
    elif plan == "enterprise":
        # Enterprise: all models
        models = AVAILABLE_MODELS
    else:
        models = MINDSTATE_MODELS

    # Return models with display names
    result = []
    for m in models:
        entry = {"id": m, "name": MINDSTATE_MODEL_NAMES.get(m, m)}
        if m in MINDSTATE_MODELS:
            entry["provider"] = "mindstate"
        result.append(entry)

    return {"models": result}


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


@router.get("/default/effective")
def get_effective_default_for_user(user_id: str, db: Session = Depends(get_db)):
    """
    Resolve effective LLM for a user with priority:
    user -> user's default workspace -> user's client -> global -> HARDCODED_FALLBACK
    Returns model and source information.
    """
    if not user_id:
        raise HTTPException(status_code=400, detail="user_id is required")

    # 1) load user (to know client's id and default_workspace_id)
    user = db.execute(select(UserModel).where(UserModel.id == user_id)).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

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
        return {"model": rec.model, "source": "user", "scope": "user", "scope_id": user_id}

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
        return {"model": rec.model, "source": "global", "scope": "global", "scope_id": "global"}

    # 6) fallback
    return {"model": HARDCODED_FALLBACK, "source": "fallback", "scope": None, "scope_id": None}
