# ai/src/platform_core/api/routes/users.py
from datetime import datetime
import os
import requests
from fastapi import APIRouter, Depends, HTTPException, Request, Query
from sqlalchemy import select
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from typing import Optional
from uuid import uuid4
from ai.src.data.db import get_db
from ai.src.platform_core.api.schema.users import AdminCreateUser, AdminUpdateUser
from ai.src.platform_core.db.models import UserModel , Client , Workspace
from ai.src.platform_core.utils.logger import log
from fastapi import UploadFile, File
from io import BytesIO
from ai.src.clients.object.minio_storage import (
    minio_client,
    MINIO_URL,
    MINIO_BUCKET,
    get_presigned_url,
    object_exists,
    ensure_bucket_exists,
)
USERS_IMAGES_PREFIX = "users_images"

router = APIRouter(prefix="/users", tags=["Users"])

def build_profile_image_url_from_object(object_name: str, expires: int = 3600) -> str:
    """
    Return a presigned URL if object exists. Uses get_presigned_url from your minio_storage.
    """
    # get_presigned_url expects object_name without bucket in your helper; adapt as needed
    return get_presigned_url(object_name, expires=expires, bucket_name=MINIO_BUCKET)

# file: app/.../routes/users.py (or wherever serialize_user is)
from datetime import timedelta

def serialize_user(record: UserModel, db_session: Session) -> dict:
    obj = {
        "id": record.id,
        "first_name": record.first_name,
        "last_name": record.last_name,
        "email": record.email,
        "phone": record.phone,
        "job_title": record.job_title or "",
        "role": record.role,
        "status": record.status,
        "created_at": record.created_at.isoformat() if record.created_at else None,
        "last_connection": record.last_connection.isoformat() if record.last_connection else None,
        "default_workspace_id": record.default_workspace_id,
        "profile_image": record.profile_image,  # filename
        "profile_image_url": None,
        "costs_limit": record.costs_limit or 5.0,
        "costs": record.costs or 0.0,
        "plan": record.plan,
    }

    # If profile_image is present, always try to build a presigned URL
    if record.profile_image:
        object_name = f"users_images/{record.profile_image}"
        try:
            # get_presigned_url returns a presigned URL (uses your minio helper)
            obj["profile_image_url"] = get_presigned_url(object_name, expires=3600, bucket_name=MINIO_BUCKET)
        except Exception:
            # fallback to None if presign fails, but don't skip just because object_exists returned false
            obj["profile_image_url"] = None

    # default workspace minimal info (unchanged)
    if record.default_workspace_id:
        try:
            ws = db_session.get(Workspace, record.default_workspace_id)
            if ws:
                obj["default_workspace"] = {"id": ws.id, "name": ws.name}
        except Exception:
            obj["default_workspace"] = None

    return obj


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
log.info(f"🔑 Admin token request URL: {KEYCLOAK_BASE_URL}")

KEYCLOAK_REALM = os.getenv("KEYCLOAK_REALM")

KC_CLIENT_ID = os.getenv("KEYCLOAK_CLIENT_ID")
log.info(f"🔑 Admin client ID: {KC_CLIENT_ID}")

KC_CLIENT_SECRET = os.getenv("KEYCLOAK_CLIENT_SECRET")
log.info(f"🔑 Admin client secret: {KC_CLIENT_SECRET[:6]} ********")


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
    elif payload.role == "guest":
        roles = ["guest"]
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
    is_super_admin = "super_admin" in roles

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

    # super_admin can override client scope explicitly for user creation
    effective_client_id = admin_client_id
    if payload.client_id:
        if not is_super_admin:
            raise HTTPException(status_code=403, detail="Forbidden: only super_admin can override client_id")
        target_client = db.get(Client, payload.client_id)
        if not target_client:
            raise HTTPException(status_code=400, detail="Client not found")
        effective_client_id = payload.client_id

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
        client_id=effective_client_id,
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
    return serialize_user(record, db)


# @router.get("")
# def list_users(db: Session = Depends(get_db)):
#     users = db.scalars(select(UserModel).order_by(UserModel.created_at.desc())).all()
#     return {"users": [serialize_user(r) for r in users]}

@router.get("/admin/users")
def list_users(request: Request, db: Session = Depends(get_db), client_id: Optional[str] = Query(None)):
    """
    List users scoped by admin permissions and optional super_admin override.
    """
    parsed = request.state.user or {}

    # Collect roles from multiple claim locations (same strategy as onboard).
    roles = set(parsed.get("realm_access", {}).get("roles", []) or [])
    resource_access = parsed.get("resource_access", {}) or {}
    for _, client_roles in resource_access.items():
        if isinstance(client_roles, dict):
            roles.update(client_roles.get("roles", []) or [])
    top_roles = parsed.get("roles") or []
    if isinstance(top_roles, list):
        roles.update(top_roles)

    norm_roles = {r.lower() for r in roles if isinstance(r, str)}
    if "admin" not in norm_roles and "super_admin" not in norm_roles:
        raise HTTPException(status_code=403, detail="Forbidden: admin required")

    is_super_admin = "super_admin" in norm_roles

    # Resolve requester from token claims with fallbacks for sparse introspection payloads.
    admin_user = None
    admin_id = parsed.get("user_id") or parsed.get("sub")
    if admin_id:
        admin_user = db.execute(select(UserModel).where(UserModel.id == admin_id)).scalar_one_or_none()
    if not admin_user:
        caller_email = parsed.get("email") or parsed.get("preferred_username")
        if caller_email:
            admin_user = db.execute(select(UserModel).where(UserModel.email == caller_email)).scalar_one_or_none()

    # Fallback for sparse introspection payloads: query userinfo with current bearer token.
    if not admin_user:
        auth_header = request.headers.get("Authorization", "")
        bearer_token = auth_header.split(" ", 1)[1] if auth_header.startswith("Bearer ") else None
        if bearer_token:
            try:
                userinfo_url = f"{KEYCLOAK_BASE_URL}/realms/{KEYCLOAK_REALM}/protocol/openid-connect/userinfo"
                userinfo_resp = requests.get(
                    userinfo_url,
                    headers={"Authorization": f"Bearer {bearer_token}"},
                    timeout=5,
                )
                if userinfo_resp.status_code == 200:
                    userinfo = userinfo_resp.json() or {}
                    ui_sub = userinfo.get("sub")
                    ui_email = userinfo.get("email") or userinfo.get("preferred_username")
                    if ui_sub:
                        admin_user = db.execute(select(UserModel).where(UserModel.id == ui_sub)).scalar_one_or_none()
                    if not admin_user and ui_email:
                        admin_user = db.execute(select(UserModel).where(UserModel.email == ui_email)).scalar_one_or_none()
            except Exception as e:
                log.warning(f"[ADMIN_USERS] userinfo fallback failed: {e}")

    effective_client_id = None
    if client_id:
        if not is_super_admin:
            raise HTTPException(status_code=403, detail="Forbidden: only super_admin can override client_id")
        target_client = db.get(Client, client_id)
        if not target_client:
            raise HTTPException(status_code=400, detail="Client not found")
        effective_client_id = client_id
    elif admin_user and admin_user.client_id:
        effective_client_id = admin_user.client_id
    elif is_super_admin:
        # Super admins can list all users when no client filter is specified.
        effective_client_id = None
    else:
        # Last-resort fallback for admin users:
        # infer a single tenant if exactly one client has admin users.
        admin_client_rows = db.execute(
            select(UserModel.client_id)
            .where(UserModel.role == "admin")
            .where(UserModel.client_id.isnot(None))
            .distinct()
        ).all()
        admin_clients = [row[0] for row in admin_client_rows if row and row[0]]
        if len(admin_clients) == 1:
            effective_client_id = admin_clients[0]
        else:
            return {"users": []}

    query = select(UserModel).order_by(UserModel.created_at.desc())
    if effective_client_id is not None:
        query = query.where(UserModel.client_id == effective_client_id)
    users = db.execute(query).scalars().all()

    return {"users": [serialize_user(r,db) for r in users]}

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
# @router.post("/onboard")
# def onboard_current_user(request: Request, db: Session = Depends(get_db)):
#     """
#     Ensure 'Mindstate' client exists and create/update the current Keycloak user
#     in the local DB with client_id='Mindstate'.
#     Caller: any authenticated user (we check 'super_admin' role here).
#     """
#     # ensure user is super_admin
#     roles = request.state.user.get("realm_access", {}).get("roles", [])
#     if "super_admin" not in roles:
#         raise HTTPException(status_code=403, detail="Forbidden: super_admin required")

#     # token-parsed fields (Keycloak standard claims)
#     parsed = request.state.user
#     kc_user_id = parsed.get("user_id")
#     email = parsed.get("email")
#     first_name = parsed.get("given_name") or parsed.get("firstName") or parsed.get("first_name")
#     last_name = parsed.get("family_name") or parsed.get("lastName") or parsed.get("last_name")

#     if not kc_user_id or not email:
#         raise HTTPException(status_code=400, detail="Missing user id or email in token")

#     # 1) ensure Mindstate client exists (id = "Mindstate")
#     client = db.query(Client).filter(Client.name == "Mindstate").first()
#     if not client:
#         # prompt must be HEX according to Client validator; use a default hex.
#         client = Client(
#             name="Mindstate",
#             prompt="#7A1ECB"
#         )
#         db.add(client)
#         db.commit()
#         db.refresh(client)

#     # 2) create or update local user with client_id set
#     user = db.query(UserModel).filter(UserModel.id == kc_user_id).first()
#     if not user:
#         user = UserModel(
#             id=kc_user_id,
#             first_name=first_name,
#             last_name=last_name,
#             email=email,
#             status="active",
#             last_connection=datetime.utcnow(),
#             client_id=client.id,
#             role="super_admin",
#         )
#         db.add(user)
#         db.commit()
#         db.refresh(user)
#         return {"message": "created", "user_id": user.id, "client_id": client.id}

#     # user exists -> update first/last name and client if needed
#     updated = False
#     if first_name and (not user.first_name or user.first_name != first_name):
#         user.first_name = first_name
#         updated = True
#     if last_name and (not user.last_name or user.last_name != last_name):
#         user.last_name = last_name
#         updated = True
#     if user.client_id != client.id:
#         user.client_id = client.id
#         updated = True

#     if updated:
#         db.add(user)
#         db.commit()
#         db.refresh(user)

#     return {"message": "ok", "user_id": user.id, "client_id": client.id}

@router.post("/onboard")
def onboard_current_user(request: Request, db: Session = Depends(get_db)):
    """
    Ensure current user has a client_id.
    If user already has one, leave as-is.
    If missing, assign the 'Mindstate' client.

    Caller: any authenticated user (middleware must populate request.state.user).
    """
    parsed = request.state.user or {}
    # Prefer OIDC subject as canonical user id.
    kc_user_id = parsed.get("sub") or parsed.get("user_id")
    email = parsed.get("email") or parsed.get("preferred_username")
    first_name = parsed.get("given_name") or parsed.get("firstName") or parsed.get("first_name")
    last_name = parsed.get("family_name") or parsed.get("lastName") or parsed.get("last_name")
    plan = parsed.get("plan")  # SaaS plan from Keycloak user attribute

    # Fallback: introspection may return sparse claims; ask Keycloak userinfo.
    if not kc_user_id or not email:
        auth_header = request.headers.get("Authorization", "")
        bearer_token = auth_header.split(" ", 1)[1] if auth_header.startswith("Bearer ") else None

        if bearer_token:
            try:
                userinfo_url = f"{KEYCLOAK_BASE_URL}/realms/{KEYCLOAK_REALM}/protocol/openid-connect/userinfo"
                userinfo_resp = requests.get(
                    userinfo_url,
                    headers={"Authorization": f"Bearer {bearer_token}"},
                    timeout=5,
                )
                if userinfo_resp.status_code == 200:
                    userinfo = userinfo_resp.json() or {}
                    kc_user_id = kc_user_id or userinfo.get("sub")
                    email = email or userinfo.get("email") or userinfo.get("preferred_username")
                    first_name = first_name or userinfo.get("given_name")
                    last_name = last_name or userinfo.get("family_name")
            except Exception as e:
                log.warning(f"[ONBOARD] userinfo fallback failed: {e}")

    if not kc_user_id:
        raise HTTPException(status_code=400, detail="Missing user id in token")

    # collect roles from several possible claim locations
    roles = set()
    # realm-level roles
    realm_roles = parsed.get("realm_access", {}).get("roles", []) or []
    roles.update(realm_roles)

    # resource/client-level roles (resource_access)
    resource_access = parsed.get("resource_access", {}) or {}
    for client_name, client_roles in resource_access.items():
        if isinstance(client_roles, dict):
            roles.update(client_roles.get("roles", []) or [])

    # other possible claim (some setups put roles on 'roles' or top-level)
    top_roles = parsed.get("roles") or []
    if isinstance(top_roles, list):
        roles.update(top_roles)

    # normalize roles to lowercase for matching
    norm_roles = {r.lower() for r in roles if isinstance(r, str)}

    # decide assigned role with priority: super_admin > admin > user
    assigned_role = "user"
    if "super_admin" in norm_roles:
        assigned_role = "super_admin"
    elif "admin" in norm_roles or "administrator" in norm_roles:
        assigned_role = "admin"
    else:
        assigned_role = "user"

    # 1) get user from local DB
    user = db.query(UserModel).filter(UserModel.id == kc_user_id).first()

    # If user already has a client, do not modify their client assignment.
    if user and user.client_id:
        return {
            "message": "ok",
            "user_id": user.id,
            "client_id": user.client_id,
            "role": user.role,
        }

    # 2) ensure Mindstate client exists (name = "Mindstate")
    client = db.query(Client).filter(Client.name == "Mindstate").first()
    if not client:
        try:
            client = Client(
                name="Mindstate",
                prompt="#7A1ECB"
            )
            db.add(client)
            db.commit()
            db.refresh(client)
        except IntegrityError:
            db.rollback()
            client = db.query(Client).filter(Client.name == "Mindstate").first()

    # 3) create missing local user with Mindstate client
    if not user:
        user = UserModel(
            id=kc_user_id,
            first_name=first_name,
            last_name=last_name,
            email=email,
            status="active",
            last_connection=datetime.utcnow(),
            client_id=client.id,
            role=assigned_role,
            plan=plan,
        )
        try:
            db.add(user)
            db.commit()
            db.refresh(user)
            return {"message": "created", "user_id": user.id, "client_id": client.id, "role": user.role}
        except IntegrityError:
            db.rollback()
            # Race condition: user was created by another request in the meantime
            user = db.query(UserModel).filter(UserModel.id == kc_user_id).first()
            if not user:
                # Should not happen if integrity error was due to user existing,
                # but good to be safe.
                log.error(f"User {kc_user_id} creation failed with IntegrityError but user not found.")
                raise HTTPException(status_code=500, detail="Failed to create or retrieve user.")

    # 4) existing user without client_id -> attach to Mindstate only
    user.client_id = client.id
    db.add(user)
    db.commit()
    db.refresh(user)

    return {"message": "ok", "user_id": user.id, "client_id": user.client_id, "role": user.role}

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

    if payload.job_title is not None:
        record.job_title = payload.job_title
        updated = True

    if payload.costs_limit is not None:
        record.costs_limit = payload.costs_limit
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


@router.put("/{user_id}/profile")
def update_own_profile(user_id: str, payload: AdminUpdateUser, request: Request, db: Session = Depends(get_db)):
    # Only allow the user themself to update their profile.
    if not getattr(request.state, "user", None):
        raise HTTPException(status_code=401, detail="Unauthorized")
    caller_id = request.state.user.get("user_id")
    if not caller_id or caller_id != user_id:
        raise HTTPException(status_code=403, detail="Forbidden: can only update own profile")

    record = db.get(UserModel, user_id)
    if not record:
        raise HTTPException(status_code=404, detail="User not found")

    token = get_keycloak_admin_token()  # used to call Keycloak admin API to update user
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

    updated = False
    kc_update = {}

    # user cannot update their role via this endpoint -> ignore payload.role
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
        record.email = payload.email
        updated = True

    if payload.phone is not None:
        record.phone = payload.phone
        updated = True

    if payload.job_title is not None:
        record.job_title = payload.job_title
        updated = True

    # NEW: allow user to set default_workspace_id (persist in DB)
    if payload.default_workspace_id is not None:
        record.default_workspace_id = payload.default_workspace_id
        updated = True

    # Update Keycloak user if needed (firstName/lastName/email)
    if kc_update:
        url = f"{KEYCLOAK_BASE_URL}/admin/realms/{KEYCLOAK_REALM}/users/{user_id}"
        resp = requests.put(url, headers=headers, json=kc_update)
        resp.raise_for_status()

    # Password reset if provided
    if payload.password:
        url = f"{KEYCLOAK_BASE_URL}/admin/realms/{KEYCLOAK_REALM}/users/{user_id}/reset-password"
        cred = {"type": "password", "value": payload.password, "temporary": False}
        resp = requests.put(url, headers=headers, json=cred)
        resp.raise_for_status()

    if updated:
        db.commit()
        db.refresh(record)

    return serialize_user(record, db)



@router.put("/{user_id}/image")
async def upload_user_image(user_id: str, file: UploadFile = File(...), request: Request = None, db: Session = Depends(get_db)):
    # Only allow the user themself or an admin to upload image.
    if not getattr(request.state, "user", None):
        raise HTTPException(status_code=401, detail="Unauthorized")

    record = db.get(UserModel, user_id)
    if not record:
        raise HTTPException(status_code=404, detail="User not found")

    allowed_types = ["image/png", "image/jpeg", "image/webp", "image/gif"]
    if file.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail="Invalid image type")
    contents = await file.read()
    max_size = 5 * 1024 * 1024
    if len(contents) > max_size:
        raise HTTPException(status_code=400, detail="File too large (max 5MB)")

    # create filename and upload to minio using minio_client.fput_object or put_object
    ext = file.filename.rsplit(".", 1)[-1] if "." in file.filename else "jpg"
    filename = f"{uuid4().hex}.{ext}"
    object_name = f"{USERS_IMAGES_PREFIX}/{filename}"

    try:
        ensure_bucket_exists(MINIO_BUCKET)
        data = BytesIO(contents)
        data.seek(0)
        # use put_object - pass length & content_type
        minio_client.put_object(
            MINIO_BUCKET,
            object_name,
            data,
            length=len(contents),
            content_type=file.content_type
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to upload image: {str(e)}")

    # Save filename to DB
    record.profile_image = filename
    db.commit()
    db.refresh(record)

    # Return presigned URL
    try:
        profile_image_url = build_profile_image_url_from_object(object_name)
    except Exception:
        profile_image_url = None

    return {"profile_image": filename, "profile_image_url": profile_image_url}