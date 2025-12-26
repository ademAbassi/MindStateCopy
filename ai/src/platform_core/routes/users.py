# ai/src/generic_agents/routes/users.py
from datetime import datetime
import os
import requests
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import UserCreate, UserModel , Client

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
    role: str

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

class AdminUpdateUser(BaseModel):
    first_name: str | None = None
    last_name: str | None = None
    email: EmailStr | None = None
    phone: str | None = None
    password: str | None = None
    role: str | None = None
# ==============================
# HELPERS
# ==============================
def serialize_user(record: UserModel, roles: list[str] | None = None) -> dict:
    data = {
        "id": record.id,
        "first_name": record.first_name,
        "last_name": record.last_name,
        "email": record.email,
        "phone": record.phone,
        "status": record.status,
        "last_connection": record.last_connection,
        "password": getattr(record, "password", None),
        "default_workspace_id": getattr(record, "default_workspace_id", None),
    }
    role = getattr(record, "role", None)
    if not role:
        if roles is not None:
            if "super_admin" in roles:
                role = "super_admin"
            elif "admin" in roles:
                role = "admin"
            else:
                role = "user"
        else:
            role = "user"

    data["role"] = role
    return data

def get_current_realm_roles(kc_user_id: str, token: str) -> list[dict]:
    headers = {"Authorization": f"Bearer {token}"}
    url = f"{KEYCLOAK_BASE_URL}/admin/realms/{KEYCLOAK_REALM}/users/{kc_user_id}/role-mappings/realm"
    resp = requests.get(url, headers=headers)
    print("🔍 KC Get Roles:", resp.status_code, resp.text[:200])
    resp.raise_for_status()
    return resp.json()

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


def assign_keycloak_roles(kc_user_id: str, role_names: list[str], token: str):
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }

    roles = []
    for role_name in role_names:
        # Get role details
        url = f"{KEYCLOAK_BASE_URL}/admin/realms/{KEYCLOAK_REALM}/roles/{role_name}"
        resp = requests.get(url, headers=headers)
        print("🔍 KC Get Role:", resp.status_code, resp.text[:200])

        if resp.status_code != 200:
            raise HTTPException(status_code=500, detail=f"Failed to fetch role {role_name}")

        roles.append(resp.json())

    # Assign roles to user
    url = f"{KEYCLOAK_BASE_URL}/admin/realms/{KEYCLOAK_REALM}/users/{kc_user_id}/role-mappings/realm"
    resp = requests.post(url, headers=headers, json=roles)
    print("🔍 KC Assign Roles:", resp.status_code, resp.text[:200])

    if resp.status_code not in (201, 204):
        raise HTTPException(status_code=500, detail="Failed to assign roles in Keycloak")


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

    if resp.status_code not in (201, 204):
        raise HTTPException(status_code=500, detail="Failed to create user in Keycloak")

    location = resp.headers.get("Location")
    if not location:
        raise HTTPException(status_code=500, detail="Cannot obtain Keycloak user ID")

    kc_user_id = location.rstrip("/").split("/")[-1]

    # Determine roles based on selected role
    if payload.role == "user":
        roles = ["user"]
    elif payload.role == "admin":
        roles = ["user", "admin"]
    elif payload.role == "super_admin":
        roles = ["user", "admin", "super_admin"]
    else:
        raise HTTPException(status_code=400, detail="Invalid role")

    # Assign roles
    assign_keycloak_roles(kc_user_id, roles, token)

    return kc_user_id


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

    # Get admin's client_id
    admin_id = request.state.user.get("user_id")
    admin_client_id = None

    #breakpoint()

    if admin_id:
        admin_user = db.execute(
            select(UserModel).where(UserModel.id == admin_id)
        ).scalar_one_or_none()

        if admin_user:
            admin_client_id = admin_user.client_id
        else:
            print("Admin user not found in database")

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
        client_id=admin_client_id,
        role=payload.role,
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

@router.get("/admin/users")
def list_users(request: Request, db: Session = Depends(get_db)):
    """
    List all users that belong to the same client as the authenticated admin.
    """
    # Get the authenticated user's ID (sub) from Keycloak token
    admin_id = request.state.user.get("user_id")
    if not admin_id:
        raise HTTPException(status_code=401, detail="Authentication required")

    # Find the admin in the local DB to get their client_id
    admin_user = db.execute(
        select(UserModel).where(UserModel.id == admin_id)
    ).scalar_one_or_none()

    if not admin_user:
        raise HTTPException(status_code=403, detail="Admin user not found in database")

    admin_client_id = admin_user.client_id
    if not admin_client_id:
        # If the admin has no client_id, you can decide:
        # - return empty list
        # - raise error
        # For now, we'll return empty list (or you can raise 403)
        return {"users": []}

    # Query users with the same client_id, ordered by creation date descending
    query = (
        select(UserModel)
        .where(UserModel.client_id == admin_client_id)
        .order_by(UserModel.created_at.desc())
    )
    users = db.execute(query).scalars().all()

    return {"users": [serialize_user(r) for r in users]}

@router.put("/{user_id}/status")
def update_status(
    user_id: str,
    status: str,
    request: Request,
    db: Session = Depends(get_db)
):
    roles = request.state.user.get("realm_access", {}).get("roles", [])
    if "admin" not in roles and "super_admin" not in roles:
        raise HTTPException(status_code=403, detail="Forbidden")

    if status not in ["active", "inactive"]:
        raise HTTPException(status_code=400, detail="Invalid status")

    record = db.get(UserModel, user_id)
    if not record:
        raise HTTPException(status_code=404, detail="User not found")

    # 🔑 Update Keycloak
    token = get_keycloak_admin_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }

    resp = requests.put(
        f"{KEYCLOAK_BASE_URL}/admin/realms/{KEYCLOAK_REALM}/users/{user_id}",
        headers=headers,
        json={"enabled": status == "active"},
    )
    print("🔍 KC Update Enabled:", resp.status_code, resp.text[:200])
    resp.raise_for_status()

    # 🗄 Update DB
    record.status = status
    record.last_connection = datetime.utcnow()
    db.commit()

    return {
        "message": "User status updated",
        "status": status,
        "keycloak_enabled": status == "active",
    }



def delete_keycloak_user(kc_user_id: str):
    token = get_keycloak_admin_token()
    headers = {
        "Authorization": f"Bearer {token}",
    }
    url = f"{KEYCLOAK_BASE_URL}/admin/realms/{KEYCLOAK_REALM}/users/{kc_user_id}"
    resp = requests.delete(url, headers=headers)
    if resp.status_code not in (204, 404):
        raise HTTPException(
            status_code=500,
            detail=f"Failed to delete user from Keycloak: {resp.status_code} - {resp.text}"
        )
    # 404 means the user was already gone or doesn't exist in Keycloak — we can ignore it

@router.delete("/{user_id}")
def delete_user(user_id: str, db: Session = Depends(get_db)):
    # Fetch the user from the local DB
    record = db.get(UserModel, user_id)
    if not record:
        raise HTTPException(status_code=404, detail="User not found")

    # Delete from Keycloak first (if it exists)
    try:
        delete_keycloak_user(user_id)  # user_id is the same as Keycloak ID
    except HTTPException as exc:
        # If Keycloak deletion fails, we can log it but still proceed with DB deletion
        print(f"Warning: Keycloak deletion failed: {exc.detail}")
        # Optionally, raise an error if you want to block deletion when Keycloak fails
        # raise exc

    # Now delete from local database
    db.delete(record)
    db.commit()

    return {"message": "User deleted successfully from both database and Keycloak", "user_id": user_id}




# new endpoint
@router.post("/onboard")
def onboard_current_user(request: Request, db: Session = Depends(get_db)):
    """
    Ensure 'Mindstate' client exists and create/update the current Keycloak user
    in the local DB with client_id='Mindstate'.
    Caller: any authenticated user (we check 'super_admin' role here).
    """
    # ensure user is super_admin
    roles = request.state.user.get("realm_access", {}).get("roles", [])
    if "super_admin" not in roles:
        raise HTTPException(status_code=403, detail="Forbidden: super_admin required")

    # token-parsed fields (Keycloak standard claims)
    parsed = request.state.user
    kc_user_id = parsed.get("sub") or parsed.get("user_id")
    email = parsed.get("email")
    first_name = parsed.get("given_name") or parsed.get("firstName") or parsed.get("first_name")
    last_name = parsed.get("family_name") or parsed.get("lastName") or parsed.get("last_name")

    if not kc_user_id or not email:
        raise HTTPException(status_code=400, detail="Missing user id or email in token")

    # 1) ensure Mindstate client exists (id = "Mindstate")
    client = db.query(Client).filter(Client.name == "Mindstate").first()
    if not client:
        # prompt must be HEX according to Client validator; use a default hex.
        client = Client(
            name="Mindstate",
            prompt="#7A1ECB"
        )
        db.add(client)
        db.commit()
        db.refresh(client)

    # 2) create or update local user with client_id set
    user = db.query(UserModel).filter(UserModel.id == kc_user_id).first()
    if not user:
        user = UserModel(
            id=kc_user_id,
            first_name=first_name,
            last_name=last_name,
            email=email,
            status="active",
            last_connection=datetime.utcnow(),
            client_id=client.id,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return {"message": "created", "user_id": user.id, "client_id": client.id}

    # user exists -> update first/last name and client if needed
    updated = False
    if first_name and (not user.first_name or user.first_name != first_name):
        user.first_name = first_name
        updated = True
    if last_name and (not user.last_name or user.last_name != last_name):
        user.last_name = last_name
        updated = True
    if user.client_id != client.id:
        user.client_id = client.id
        updated = True

    if updated:
        db.add(user)
        db.commit()
        db.refresh(user)

    return {"message": "ok", "user_id": user.id, "client_id": client.id}


@router.get("/{user_id}/roles")
def get_user_roles(user_id: str, request: Request, db: Session = Depends(get_db)):
    roles = request.state.user.get("realm_access", {}).get("roles", [])
    if "admin" not in roles and "super_admin" not in roles:
        raise HTTPException(status_code=403, detail="Forbidden: admin required")
    token = get_keycloak_admin_token()
    current_roles = get_current_realm_roles(user_id, token)
    return {"roles": [r["name"] for r in current_roles]}

@router.put("/{user_id}")
def update_user(user_id: str, payload: AdminUpdateUser, request: Request, db: Session = Depends(get_db)):
    roles = request.state.user.get("realm_access", {}).get("roles", [])
    if "admin" not in roles and "super_admin" not in roles:
        raise HTTPException(status_code=403, detail="Forbidden: admin required")

    record = db.get(UserModel, user_id)
    if not record:
        raise HTTPException(status_code=404, detail="User not found")

    token = get_keycloak_admin_token()
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

    updated = False
    kc_update = {}

    if payload.first_name is not None:
        kc_update["firstName"] = payload.first_name
        record.first_name = payload.first_name
        updated = True

    if payload.last_name is not None:
        kc_update["lastName"] = payload.last_name
        record.last_name = payload.last_name
        updated = True

    
    if payload.email is not None:
        if payload.email != record.email:
            existing = db.execute(select(UserModel).where(UserModel.email == payload.email)).scalar_one_or_none()
            if existing:
                raise HTTPException(status_code=400, detail="Email already exists")
        kc_update["email"] = payload.email
        kc_update["username"] = payload.email
        record.email = payload.email
        updated = True

    if payload.phone is not None:
        record.phone = payload.phone
        updated = True

    # Update Keycloak user if needed
    if kc_update:
        url = f"{KEYCLOAK_BASE_URL}/admin/realms/{KEYCLOAK_REALM}/users/{user_id}"
        resp = requests.put(url, headers=headers, json=kc_update)
        print("🔍 KC Update User:", resp.status_code, resp.text[:200])
        resp.raise_for_status()

    # Password reset if provided
    if payload.password:
        url = f"{KEYCLOAK_BASE_URL}/admin/realms/{KEYCLOAK_REALM}/users/{user_id}/reset-password"
        cred = {"type": "password", "value": payload.password, "temporary": False}
        resp = requests.put(url, headers=headers, json=cred)
        print("🔍 KC Reset Password:", resp.status_code, resp.text[:200])
        resp.raise_for_status()

    # Role update if provided
        # Role update if provided
    if payload.role:
        if payload.role not in ["user", "admin", "super_admin"]:
            raise HTTPException(status_code=400, detail="Invalid role")

        desired_names = {
            "user": ["user"],
            "admin": ["user", "admin"],
            "super_admin": ["user", "admin", "super_admin"]
        }[payload.role]

        current_roles = get_current_realm_roles(user_id, token)
        current_names = [r["name"] for r in current_roles]

        to_add_names = [n for n in desired_names if n not in current_names]
        to_remove_names = [n for n in current_names if n not in desired_names]

        to_add = []
        for name in to_add_names:
            url = f"{KEYCLOAK_BASE_URL}/admin/realms/{KEYCLOAK_REALM}/roles/{name}"
            resp = requests.get(url, headers=headers)
            resp.raise_for_status()
            to_add.append(resp.json())

        to_remove = []
        for name in to_remove_names:
            url = f"{KEYCLOAK_BASE_URL}/admin/realms/{KEYCLOAK_REALM}/roles/{name}"
            resp = requests.get(url, headers=headers)
            resp.raise_for_status()
            to_remove.append(resp.json())

        mappings_url = f"{KEYCLOAK_BASE_URL}/admin/realms/{KEYCLOAK_REALM}/users/{user_id}/role-mappings/realm"

        if to_remove:
            resp = requests.delete(mappings_url, headers=headers, json=to_remove)
            print("🔍 KC Remove Roles:", resp.status_code, resp.text[:200])
            resp.raise_for_status()

        if to_add:
            resp = requests.post(mappings_url, headers=headers, json=to_add)
            print("🔍 KC Add Roles:", resp.status_code, resp.text[:200])
            resp.raise_for_status()

        # <-- Persist the role locally (only after Keycloak succeeded)
        record.role = payload.role
        updated = True


    if updated:
        db.commit()

    return {"message": "User updated"}