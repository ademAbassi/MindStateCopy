"""
Admin Registrations — Dashboard API for managing pending SaaS signups.
Provides endpoints to list, activate, and reject pending registrations.
"""
from datetime import datetime
from typing import Optional

import json
import requests as http_requests
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import PendingRegistration, UserModel
from ai.src.routes.registration_emails import (
    PLAN_CONFIG,
    _kc_admin_token,
    _send,
    _activation_confirmation_html,
    KEYCLOAK_URL,
    KEYCLOAK_REALM,
)

router = APIRouter(prefix="/admin/registrations", tags=["Admin Registrations"])

ADMIN_ROLES = {"admin", "super_admin"}


def _require_admin(request: Request):
    """Dependency that rejects non-admin users."""
    try:
        user = request.state.user
        # realm_access may be a dict or a JSON string depending on Keycloak config
        realm_access = user.get("realm_access", {})
        if isinstance(realm_access, str):
            realm_access = json.loads(realm_access)
        roles = set(realm_access.get("roles", []))
        # Also check resource_access for the client roles
        resource_access = user.get("resource_access", {})
        if isinstance(resource_access, str):
            resource_access = json.loads(resource_access)
        for client_roles in resource_access.values():
            if isinstance(client_roles, dict):
                roles.update(client_roles.get("roles", []))
        print(f"[admin-reg] user={user.get('email')} roles={roles}")
    except AttributeError:
        raise HTTPException(status_code=403, detail="Access denied")
    if not ADMIN_ROLES.intersection(roles):
        raise HTTPException(status_code=403, detail="Admin role required")


# ── Schemas ──────────────────────────────────────────────────────────────────

class ActivatePayload(BaseModel):
    notes: Optional[str] = None


class RejectPayload(BaseModel):
    notes: Optional[str] = None


class ChangePlanPayload(BaseModel):
    plan: str  # starter, pro, entreprise


# ── Helpers ──────────────────────────────────────────────────────────────────

def _find_keycloak_user_by_email(email: str) -> str | None:
    """Find a Keycloak user ID by email. Returns user_id or None."""
    try:
        token = _kc_admin_token()
        headers = {"Authorization": f"Bearer {token}"}
        resp = http_requests.get(
            f"{KEYCLOAK_URL}/admin/realms/{KEYCLOAK_REALM}/users",
            params={"email": email, "exact": "true"},
            headers=headers, timeout=10,
        )
        resp.raise_for_status()
        users = resp.json()
        if users:
            return users[0]["id"]
    except Exception as e:
        print(f"[admin-reg] find user by email failed: {e}")
    return None


def _enable_keycloak_user(keycloak_user_id: str, plan: str = "starter", email: str = "") -> tuple[bool, str]:
    """Enable a Keycloak user and set the plan attribute. Returns (success, error_message)."""
    # If no user ID, try to find by email
    if not keycloak_user_id and email:
        keycloak_user_id = _find_keycloak_user_by_email(email) or ""
    if not keycloak_user_id:
        return False, "No Keycloak user ID and could not find user by email"
    try:
        token = _kc_admin_token()
        headers = {"Authorization": f"Bearer {token}"}
        # Get current user to preserve existing attributes
        user_resp = http_requests.get(
            f"{KEYCLOAK_URL}/admin/realms/{KEYCLOAK_REALM}/users/{keycloak_user_id}",
            headers=headers, timeout=10,
        )
        user_resp.raise_for_status()
        user_data = user_resp.json()
        existing_attrs = user_data.get("attributes") or {}
        existing_attrs["plan"] = [plan]

        # Build full user representation for PUT (Keycloak requires complete representation)
        # Start from existing user data and only override what we need
        update_payload = dict(user_data)
        update_payload["enabled"] = True
        update_payload["attributes"] = existing_attrs
        # Remove read-only fields that Keycloak doesn't accept on PUT
        for key in ["access", "notBefore", "totp", "disableableCredentialTypes",
                     "requiredActions", "federatedIdentities", "socialLinks",
                     "userProfileMetadata"]:
            update_payload.pop(key, None)
        print(f"[admin-reg] PUT payload for {keycloak_user_id}: {update_payload}")
        r = http_requests.put(
            f"{KEYCLOAK_URL}/admin/realms/{KEYCLOAK_REALM}/users/{keycloak_user_id}",
            json=update_payload,
            headers=headers,
            timeout=10,
        )
        if r.status_code >= 400:
            print(f"[admin-reg] Keycloak PUT error {r.status_code}: {r.text}")
        r.raise_for_status()
        return True, keycloak_user_id
    except Exception as e:
        print(f"[admin-reg] enable failed for {keycloak_user_id}: {e}")
        return False, str(e)


def _delete_keycloak_user(keycloak_user_id: str) -> bool:
    try:
        token = _kc_admin_token()
        r = http_requests.delete(
            f"{KEYCLOAK_URL}/admin/realms/{KEYCLOAK_REALM}/users/{keycloak_user_id}",
            headers={"Authorization": f"Bearer {token}"},
            timeout=10,
        )
        return r.status_code in (200, 204, 404)
    except Exception as e:
        print(f"[admin-reg] delete failed: {e}")
        return False


def _serialize(reg: PendingRegistration) -> dict:
    plan_cfg = PLAN_CONFIG.get(reg.plan, PLAN_CONFIG["starter"])
    return {
        "id": reg.id,
        "first_name": reg.first_name,
        "last_name": reg.last_name,
        "email": reg.email,
        "company": reg.company or "",
        "plan": reg.plan,
        "plan_label": plan_cfg["label"],
        "amount": reg.amount,
        "payment_method": reg.payment_method or "",
        "status": reg.status,
        "keycloak_user_id": reg.keycloak_user_id or "",
        "notes": reg.notes or "",
        "created_at": reg.created_at.isoformat() if reg.created_at else None,
        "activated_at": reg.activated_at.isoformat() if reg.activated_at else None,
    }


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/")
def list_registrations(
    status: Optional[str] = Query(None, description="Filter: pending, activated, rejected"),
    db: Session = Depends(get_db),
    _admin=Depends(_require_admin),
):
    """List all registrations, optionally filtered by status."""
    query = db.query(PendingRegistration).order_by(PendingRegistration.created_at.desc())
    if status:
        query = query.filter(PendingRegistration.status == status)
    return [_serialize(r) for r in query.all()]


@router.get("/stats")
def registration_stats(db: Session = Depends(get_db), _admin=Depends(_require_admin)):
    """Quick stats for the dashboard header."""
    all_regs = db.query(PendingRegistration).all()
    return {
        "total": len(all_regs),
        "pending": sum(1 for r in all_regs if r.status == "pending"),
        "activated": sum(1 for r in all_regs if r.status == "activated"),
        "rejected": sum(1 for r in all_regs if r.status == "rejected"),
    }


@router.get("/{reg_id}")
def get_registration(reg_id: int, db: Session = Depends(get_db), _admin=Depends(_require_admin)):
    """Get a single registration detail."""
    reg = db.query(PendingRegistration).filter(PendingRegistration.id == reg_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registration not found")
    return _serialize(reg)


@router.post("/{reg_id}/activate")
def activate_registration(reg_id: int, payload: ActivatePayload = None, db: Session = Depends(get_db), _admin=Depends(_require_admin)):
    """
    Activate a pending registration:
    1. Enable Keycloak account
    2. Apply plan quotas to UserModel
    3. Send confirmation email
    4. Update registration status
    """
    reg = db.query(PendingRegistration).filter(PendingRegistration.id == reg_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registration not found")
    if reg.status == "activated":
        raise HTTPException(status_code=400, detail="Already activated")

    # 1. Enable Keycloak and set plan attribute
    enabled, kc_result = _enable_keycloak_user(reg.keycloak_user_id, plan=reg.plan, email=reg.email)
    if not enabled:
        raise HTTPException(status_code=500, detail=f"Failed to enable Keycloak account: {kc_result}")
    # Save keycloak_user_id if it was found by email lookup
    if kc_result and not reg.keycloak_user_id:
        reg.keycloak_user_id = kc_result

    # 2. Apply plan quotas
    plan_cfg = PLAN_CONFIG.get(reg.plan, PLAN_CONFIG["starter"])
    user = db.query(UserModel).filter(UserModel.email == reg.email).first()
    if user:
        user.requests_limit = plan_cfg["requests_limit"]
        user.costs_limit = plan_cfg["costs_limit"]

    # 3. Update registration
    reg.status = "activated"
    reg.activated_at = datetime.utcnow()
    if payload and payload.notes:
        reg.notes = payload.notes
    db.commit()

    # 4. Send confirmation email
    _send(
        to=reg.email,
        subject="🎉 Votre compte Intelligo! est activé !",
        html=_activation_confirmation_html(reg.first_name),
    )

    return {
        "activated": True,
        "email": reg.email,
        "plan": reg.plan,
        "plan_label": plan_cfg["label"],
        "requests_limit": plan_cfg["requests_limit"],
        "costs_limit": plan_cfg["costs_limit"],
    }


@router.post("/{reg_id}/reject")
def reject_registration(reg_id: int, payload: RejectPayload = None, db: Session = Depends(get_db), _admin=Depends(_require_admin)):
    """
    Reject a pending registration:
    1. Delete Keycloak account
    2. Mark registration as rejected
    """
    reg = db.query(PendingRegistration).filter(PendingRegistration.id == reg_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registration not found")

    # Delete Keycloak account
    if reg.keycloak_user_id:
        _delete_keycloak_user(reg.keycloak_user_id)

    reg.status = "rejected"
    if payload and payload.notes:
        reg.notes = payload.notes
    db.commit()

    return {"rejected": True, "email": reg.email}


@router.put("/{reg_id}/change-plan")
def change_plan(reg_id: int, payload: ChangePlanPayload, db: Session = Depends(get_db), _admin=Depends(_require_admin)):
    """
    Change a user's plan. Updates DB, Keycloak user attribute, and plan quotas.
    """
    if payload.plan not in PLAN_CONFIG:
        raise HTTPException(status_code=400, detail=f"Invalid plan: {payload.plan}")

    reg = db.query(PendingRegistration).filter(PendingRegistration.id == reg_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registration not found")

    old_plan = reg.plan
    plan_cfg = PLAN_CONFIG[payload.plan]

    # Update registration record
    reg.plan = payload.plan
    reg.amount = plan_cfg["default_amount"]

    # Update Keycloak user attribute
    if reg.keycloak_user_id:
        try:
            token = _kc_admin_token()
            headers = {"Authorization": f"Bearer {token}"}
            user_resp = http_requests.get(
                f"{KEYCLOAK_URL}/admin/realms/{KEYCLOAK_REALM}/users/{reg.keycloak_user_id}",
                headers=headers, timeout=10,
            )
            user_resp.raise_for_status()
            user_data = user_resp.json()
            existing_attrs = user_data.get("attributes") or {}
            existing_attrs["plan"] = [payload.plan]
            http_requests.put(
                f"{KEYCLOAK_URL}/admin/realms/{KEYCLOAK_REALM}/users/{reg.keycloak_user_id}",
                json={
                    "email": user_data.get("email", reg.email),
                    "firstName": user_data.get("firstName", ""),
                    "lastName": user_data.get("lastName", ""),
                    "attributes": existing_attrs,
                },
                headers=headers, timeout=10,
            ).raise_for_status()
        except Exception as e:
            print(f"[admin-reg] change-plan keycloak error: {e}")

    # Update plan quotas in UserModel
    user = db.query(UserModel).filter(UserModel.email == reg.email).first()
    if user:
        user.requests_limit = plan_cfg["requests_limit"]
        user.costs_limit = plan_cfg["costs_limit"]

    db.commit()

    return {
        "changed": True,
        "email": reg.email,
        "old_plan": old_plan,
        "new_plan": payload.plan,
        "new_plan_label": plan_cfg["label"],
        "amount": plan_cfg["default_amount"],
    }


@router.delete("/{reg_id}")
def delete_registration(reg_id: int, db: Session = Depends(get_db), _admin=Depends(_require_admin)):
    """Permanently delete a registration record."""
    reg = db.query(PendingRegistration).filter(PendingRegistration.id == reg_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registration not found")
    db.delete(reg)
    db.commit()
    return {"deleted": True}
