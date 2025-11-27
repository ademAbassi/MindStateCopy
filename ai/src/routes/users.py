from datetime import datetime
from uuid import uuid4
import os
import requests
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.data.models import UserCreate, UserModel

router = APIRouter(prefix="/users", tags=["Users"])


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

KEYCLOAK_BASE_URL = os.getenv("KEYCLOAK_BASE_URL")  # e.g. "http://localhost:8080"
KEYCLOAK_REALM = os.getenv("KEYCLOAK_REALM")        # e.g. "mindstate"
KC_CLIENT_ID = os.getenv("KC_ADMIN_CLIENT_ID")      # "mindstate-ai"
KC_CLIENT_SECRET = os.getenv("KC_ADMIN_CLIENT_SECRET")

def get_keycloak_admin_token() -> str:
    print("🔐 Requesting admin token...")
    url = f"{KEYCLOAK_BASE_URL}/realms/{KEYCLOAK_REALM}/protocol/openid-connect/token"
    print("➡ URL:", url)
    print("➡ client_id:", KC_CLIENT_ID)
    print("➡ client_secret:", KC_CLIENT_SECRET)

    data = {
        "client_id": KC_CLIENT_ID,
        "client_secret": KC_CLIENT_SECRET,
        "grant_type": "client_credentials",
    }

    resp = requests.post(url, data=data)

    print("🔍 Admin token response code:", resp.status_code)
    print("🔍 Admin token response body:", resp.text[:300])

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
        "credentials": [
            {
                "type": "password",
                "value": payload.password,
                "temporary": False,
            }
        ],
    }

    url = f"{KEYCLOAK_BASE_URL}/admin/realms/{KEYCLOAK_REALM}/users"

    print("➡ Creating Keycloak user at:", url)
    print("➡ Sending JSON:", kc_user)
    print("➡ Admin token starts with:", token[:20])

    resp = requests.post(url, headers=headers, json=kc_user)

    print("🔍 KC Create User status:", resp.status_code)
    print("🔍 KC Create User response:", resp.text[:500])

    if resp.status_code not in (201, 204):
        raise HTTPException(
            status_code=500,
            detail="Failed to create user in Keycloak"
        )

    location = resp.headers.get("Location")
    if not location:
        raise HTTPException(
            status_code=500,
            detail="Cannot get Keycloak user ID"
        )

    return location.rstrip("/").split("/")[-1]


from ai.src.auth import get_current_user  # whatever you use

router = APIRouter(prefix="/users", tags=["users"])

@router.post("/admin/provision")
def admin_provision_user(
    payload: AdminCreateUser,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    # 1) Check the caller is super-admin

    # roles = getattr(current_user, "roles", [])  # depends on how you parse token
    # if "superAdmin" not in roles and "admin" not in roles:
    #     raise HTTPException(status_code=403, detail="Not allowed")

    # 2) Check if email already exists in DB
    existing_email = db.execute(
        select(UserModel).where(UserModel.email == payload.email)
    ).scalar_one_or_none()
    if existing_email:
        raise HTTPException(status_code=400, detail="User with this email already exists")

    # 3) Create user in Keycloak
    kc_user_id = create_keycloak_user(payload)

    # 4) Create user in your DB (no password stored)
    db_user = UserModel(
        id=kc_user_id,                # <== use Keycloak user id
        first_name=payload.first_name,
        last_name=payload.last_name,
        email=payload.email,
        phone=payload.phone,
        prompt=None,
        selected_agent=None,
        status="active",
        last_connection=datetime.utcnow(),
    )
    db.add(db_user)
    db.commit()

    return {"message": "created", "user_id": kc_user_id}

"""
@router.post("/")
def create_user(user: UserIn, db: Session = Depends(get_db)):
    existing_email = db.execute(select(UserModel).where(UserModel.email == user.email)).scalar_one_or_none()
    if existing_email and (not user.id or existing_email.id != user.id):
        raise HTTPException(status_code=400, detail="User already exists")

    if user.id:
        existing_by_id = db.get(UserModel, user.id)
        if existing_by_id:
            existing_by_id.first_name = user.first_name
            existing_by_id.last_name = user.last_name
            existing_by_id.email = user.email
            existing_by_id.phone = user.phone
            existing_by_id.prompt = user.prompt
            existing_by_id.selected_agent = user.selected_agent
            existing_by_id.last_connection = datetime.utcnow()
            db.commit()
            return {"message": "updated", "user_id": existing_by_id.id}

    user_id = user.id or str(uuid4())
    record = UserModel(
        id=user_id,
        first_name=user.first_name,
        last_name=user.last_name,
        email=user.email,
        phone=user.phone,
        prompt=user.prompt,
        selected_agent=user.selected_agent,
        status="offline",
        last_connection=datetime.utcnow(),
    )
    db.add(record)
    db.commit()
    return {"message": "created", "user_id": user_id}
"""

@router.get("/{user_id}")
def get_user(user_id: str, db: Session = Depends(get_db)):
    record = db.get(UserModel, user_id)
    if not record:
        raise HTTPException(status_code=404, detail="User not found")
    return serialize_user(record)


@router.get("")
def list_users(db: Session = Depends(get_db)):
    results = db.scalars(select(UserModel).order_by(UserModel.created_at.desc())).all()
    return {"users": [serialize_user(r) for r in results]}


@router.put("/{user_id}/status")
def update_status(user_id: str, status: str, db: Session = Depends(get_db)):
    record = db.get(UserModel, user_id)
    if not record:
        raise HTTPException(status_code=404, detail="User not found")

    record.status = status
    record.last_connection = datetime.utcnow()
    db.commit()
    return {"ok": True, "user_id": user_id, "status": status}
