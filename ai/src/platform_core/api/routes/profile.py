# ai/src/platform_core/routes/profile.py
import logging
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.platform_core.api.schema.profile import Profile
from ai.src.platform_core.db.models import UserModel, UserProfileModel
from ai.src.platform_core.services.microsoft_oauth import (
    generate_auth_url,
    generate_admin_consent_url,
    disconnect_microsoft,
)

log = logging.getLogger("platform_core")

router = APIRouter(prefix="/profile", tags=["Profile"])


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
        "prefer_original_language": profile.prefer_original_language,
        "connector_outlook": profile.connector_outlook or False,
        "connector_teams": profile.connector_teams or False,
        "connector_sharepoint": profile.connector_sharepoint or False,
        "connector_slack": profile.connector_slack or False,
        "connector_github": profile.connector_github or False,
        "connector_google_drive": profile.connector_google_drive or False,
        "connector_gmail": profile.connector_gmail or False,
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
    profile.prefer_original_language = prof.prefer_original_language
    profile.connector_outlook = prof.connector_outlook
    profile.connector_teams = prof.connector_teams
    profile.connector_sharepoint = prof.connector_sharepoint
    profile.connector_slack = prof.connector_slack
    profile.connector_github = prof.connector_github
    profile.connector_google_drive = prof.connector_google_drive
    profile.connector_gmail = prof.connector_gmail
    db.commit()

    return {"ok": True, "profile": prof.dict()}


# ── Microsoft 365 OAuth ─────────────────────────────────────────


@router.get("/{user_id}/microsoft/connect")
def microsoft_connect(
    user_id: str,
    advanced: bool = False,
    db: Session = Depends(get_db)
):
    """
    Generate the Microsoft OAuth2 authorization URL.
    Frontend opens this URL in a popup window.
    """
    user = db.get(UserModel, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    auth_url = generate_auth_url(user_id, advanced=advanced)
    return {"auth_url": auth_url}


@router.get("/{user_id}/microsoft/admin-consent-url")
def microsoft_admin_consent(
    user_id: str,
    tenant: str | None = None,
    db: Session = Depends(get_db)
):
    """
    Generate an admin-consent URL — for IT admins of an organization
    to pre-approve MindState AI for their whole tenant.
    """
    user = db.get(UserModel, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return {"auth_url": generate_admin_consent_url(tenant_hint=tenant)}


@router.get("/{user_id}/microsoft/status")
def microsoft_status(user_id: str, db: Session = Depends(get_db)):
    """Check if user has a connected Microsoft 365 account."""
    profile = db.get(UserProfileModel, user_id)
    if not profile:
        return {"connected": False}

    return {
        "connected": bool(profile.microsoft_refresh_token),
        "email": profile.microsoft_email,
        "account_type": getattr(profile, "microsoft_account_type", None),
    }


@router.delete("/{user_id}/microsoft/disconnect")
def microsoft_disconnect_endpoint(user_id: str, db: Session = Depends(get_db)):
    """Disconnect the user's Microsoft 365 account."""
    user = db.get(UserModel, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    disconnect_microsoft(db, user_id)
    return {"ok": True, "message": "Microsoft 365 disconnected"}
