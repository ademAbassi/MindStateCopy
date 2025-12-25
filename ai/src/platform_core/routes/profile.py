# ai/src/generic_agents/routes/profile.py
"""User profile routes."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import UserModel, UserProfileModel

router = APIRouter(prefix="/profile", tags=["Profile"])


class Profile(BaseModel):
    user_id: str
    display_name: str | None = None
    locale: str | None = "en"
    notifications_enabled: bool = True
    default_workspace_id: str | None = None
    default_agent_id: str | None = None
    default_model: str | None = None


@router.get("/{user_id}")
def get_profile(user_id: str, db: Session = Depends(get_db)):
    user = db.get(UserModel, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    profile = db.get(UserProfileModel, user_id)
    if not profile:
        profile = UserProfileModel(user_id=user_id, display_name=f"User {user_id}")
        db.add(profile)
        db.commit()
        db.refresh(profile)

    return {
        "user_id": profile.user_id,
        "display_name": profile.display_name,
        "locale": profile.locale,
        "notifications_enabled": profile.notifications_enabled,
        "default_workspace_id": profile.default_workspace_id,
        "default_agent_id": profile.default_agent_id,
        "default_model": profile.default_model,
    }


@router.put("/{user_id}")
def update_profile(user_id: str, prof: Profile, db: Session = Depends(get_db)):
    user = db.get(UserModel, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    profile = db.get(UserProfileModel, user_id)
    if not profile:
        profile = UserProfileModel(user_id=user_id)
        db.add(profile)

    profile.display_name = prof.display_name
    profile.locale = prof.locale
    profile.notifications_enabled = prof.notifications_enabled
    profile.default_workspace_id = prof.default_workspace_id
    profile.default_agent_id = prof.default_agent_id
    profile.default_model = prof.default_model
    db.commit()

    return {"ok": True, "profile": prof.dict()}