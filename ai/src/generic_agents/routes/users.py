# ai/src/generic_agents/routes/users.py
from datetime import datetime
import os
import requests
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.data.models import UserCreate, UserModel

router = APIRouter(prefix="/users", tags=["Users"])


# ==============================
# MODELS
# ==============================
class UserIn(UserCreate):
    email: EmailStr

class AdminCreateUser(BaseModel):
    first_name: str
    last_name: str
    email: EmailStr
    phone: str | None = None
    password: str

class UserOut(BaseModel):
    id: str
    first_name: str | None = None
    last_name: str | None = None
    email: EmailStr | None = None
    phone: str | None = None
    prompt: str | None = None
    selected_agent: str | None = None
    status: str | None = None
    last_connection: datetime | None = None

    class Config:
        orm_mode = True


# ==============================
# HELPERS
# ==============================
def serialize_user(record: UserModel) -> dict:
    return {
        "id": record.id,
        "first_name": record.first_name,
        "last_name": record.last_name,
        "email": record.email,
        "phone": record.phone,
        "prompt": record.prompt,
        "selected_agent": record.selected_agent,
        "status": record.status,
        "last_connection": record.last_connection,
    }


# ==============================
# KEYCLOAK ADMIN API
# ==============================
KEYCLOAK_BASE_URL = os.getenv("KEYCLOAK_URL")
KEYCLOAK_REALM = os.getenv("KEYCLOAK_REALM")
KC_CLIENT_ID = os.getenv("KEYCLOAK_CLIENT_ID")
KC_CLIENT_SECRET = os.getenv("KEYCLOAK_CLIENT_SECRET")

print("🔑 Admin token request URL:", KEYCLOAK_BASE_URL)
print("🔑 Admin client ID:", KC_CLIENT_ID)
print("🔑 Admin client secret:", KC_CLIENT_SECRET[:6] + "********")

def get_keycloak_admin_token() -> str:
    print("🔐 Requesting admin token...")
    url = f"{KEYCLOAK_BASE_URL}/realms/{KEYCLOAK_REALM}/protocol/openid-connect/token"

    data = {
        "client_id": KC_CLIENT_ID,
        "client_secret": KC_CLIENT_SECRET,
        "grant_type": "client_credentials",
    }

    resp = requests.post(url, data=data)
    print("🔍 Admin token response:", resp.status_code, resp.text[:200])

    resp.raise_for_status()
    return resp.json()["access_token"]


def create_keycloak_user(payload: AdminCreateUser) -> str:
    token = get_keycloak_admin_token()

    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }

    kc_user = {
        "username": payload.email,
        "email": payload.email,
        "firstName": payload.first_name,
        "lastName": payload.last_name,
        "enabled": True,
        "emailVerified": True,
        "credentials": [{
            "type": "password",
            "value": payload.password,
            "temporary": False
        }],
    }

    url = f"{KEYCLOAK_BASE_URL}/admin/realms/{KEYCLOAK_REALM}/users"
    resp = requests.post(url, headers=headers, json=kc_user)

    print("🔍 KC Create User:", resp.status_code, resp.text[:200])

    #if resp.status_code not in (201, 204): FIXME
     #   raise HTTPException(status_code=500, detail="Failed to create user in Keycloak")

    location = resp.headers.get("Location")
    #if not location: FIXME
     #   raise HTTPException(status_code=500, detail="Cannot obtain Keycloak user ID")

    return location #.rstrip("/").split("/")[-1] FIXME


# ==============================
# ROUTES
# ==============================

@router.post("/admin/provision")
def admin_provision_user(request: Request, payload: AdminCreateUser, db: Session = Depends(get_db)):
    # 🔐 Check admin role from introspection
    roles = request.state.user.get("realm_access", {}).get("roles", [])
    if "admin" not in roles and "super_admin" not in roles:
        raise HTTPException(status_code=403, detail="Forbidden: admin required")

    # Check email not used
    existing_email = db.execute(
        select(UserModel).where(UserModel.email == payload.email)
    ).scalar_one_or_none()

    if existing_email:
        raise HTTPException(status_code=400, detail="User with this email already exists")

    # Create in Keycloak
    kc_user_id = create_keycloak_user(payload)

    # Create in local DB
    db_user = UserModel(
        id=kc_user_id,
        first_name=payload.first_name,
        last_name=payload.last_name,
        email=payload.email,
        phone=payload.phone,
        status="active",
        last_connection=datetime.utcnow(),
    )
    db.add(db_user)
    db.commit()

    return {"message": "created", "user_id": kc_user_id}


@router.get("/{user_id}")
def get_user(user_id: str, db: Session = Depends(get_db)):
    record = db.get(UserModel, user_id)
    if not record:
        raise HTTPException(status_code=404, detail="User not found")
    return serialize_user(record)


@router.get("")
def list_users(db: Session = Depends(get_db)):
    users = db.scalars(select(UserModel).order_by(UserModel.created_at.desc())).all()
    return {"users": [serialize_user(r) for r in users]}


@router.put("/{user_id}/status")
def update_status(user_id: str, status: str, db: Session = Depends(get_db)):
    record = db.get(UserModel, user_id)
    if not record:
        raise HTTPException(status_code=404, detail="User not found")

    record.status = status
    record.last_connection = datetime.utcnow()
    db.commit()

    return {"ok": True, "user_id": user_id, "status": status}

@router.delete("/{user_id}")
def delete_user(user_id: str, db: Session = Depends(get_db)):
    record = db.get(UserModel, user_id)

    if not record:
        raise HTTPException(status_code=404, detail="User not found")

    db.delete(record)
    db.commit()

    return {"message": "User deleted successfully", "user_id": user_id}