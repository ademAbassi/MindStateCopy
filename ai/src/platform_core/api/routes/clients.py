# ai/src/platform_core/routes/clients.py
import os
from io import BytesIO
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import func

from ai.src.data.db import get_db
from ai.src.platform_core.api.schema.clients import (
    ClientOut,
    ClientCreate,
    ClientUpdate,
    BrandingOut,
)
from ai.src.platform_core.db.models import Client, UserModel, Agent, Workspace
from ai.src.clients.object.minio_storage import (
    minio_client,
    MINIO_BUCKET,
    ensure_bucket_exists,
)


router = APIRouter(prefix="/clients", tags=["Clients"])

CLIENTS_BRANDING_PREFIX = "clients_branding"
_PUBLIC_AI_URL = os.getenv("PUBLIC_AI_URL", "").rstrip("/")
_ALLOWED_IMAGE_TYPES = {"image/png", "image/jpeg", "image/webp", "image/svg+xml", "image/gif"}
_MAX_LOGO_BYTES = 2 * 1024 * 1024  # 2MB


def _build_client_asset_url(client_id: str, kind: str) -> str:
    """kind = 'logo' | 'icon'. Return backend-proxied URL the SPA can hit."""
    path = f"/clients/{client_id}/{kind}"
    return f"{_PUBLIC_AI_URL}{path}" if _PUBLIC_AI_URL else path


def _serialize_client(client: Client, with_stats: bool = False, **stats) -> dict:
    out = {
        "id": client.id,
        "name": client.name,
        "prompt": client.prompt,
        "selected_workspace_id": client.selected_workspace_id,
        "display_name": client.display_name,
        "logo_scale": client.logo_scale,
        "logo_offset_x": client.logo_offset_x,
        "logo_offset_y": client.logo_offset_y,
        "icon_scale": client.icon_scale,
        "icon_offset_x": client.icon_offset_x,
        "icon_offset_y": client.icon_offset_y,
        "primary_color": client.primary_color,
        "accent_color": client.accent_color,
        "gradient_from": client.gradient_from,
        "gradient_to": client.gradient_to,
        "logo_url": _build_client_asset_url(client.id, "logo") if client.logo_filename else None,
        "icon_url": _build_client_asset_url(client.id, "icon") if client.icon_filename else None,
    }
    if with_stats:
        out.update(stats)
    return out


def _stream_minio_object(object_name: str, ext_hint: str | None = None) -> StreamingResponse:
    try:
        obj = minio_client.get_object(MINIO_BUCKET, object_name)
        data = obj.read()
        obj.close()
        obj.release_conn()
    except Exception as e:
        raise HTTPException(status_code=404, detail=f"Asset not found: {e}")

    ext = (ext_hint or "png").lower()
    mime_map = {
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "webp": "image/webp",
        "svg": "image/svg+xml",
        "gif": "image/gif",
    }
    media_type = mime_map.get(ext, "application/octet-stream")
    return StreamingResponse(
        BytesIO(data),
        media_type=media_type,
        headers={"Cache-Control": "private, max-age=300"},
    )


def _upload_image_to_minio(file: UploadFile, prefix: str) -> str:
    if file.content_type not in _ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="Invalid image type")
    contents = file.file.read()
    if len(contents) > _MAX_LOGO_BYTES:
        raise HTTPException(status_code=400, detail="File too large (max 2MB)")

    ext = (file.filename.rsplit(".", 1)[-1] if file.filename and "." in file.filename else "png").lower()
    filename = f"{uuid4().hex}.{ext}"
    object_name = f"{prefix}/{filename}"

    ensure_bucket_exists(MINIO_BUCKET)
    data = BytesIO(contents)
    data.seek(0)
    try:
        minio_client.put_object(
            MINIO_BUCKET,
            object_name,
            data,
            length=len(contents),
            content_type=file.content_type,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to upload image: {e}")

    return filename


# ============================================================
#  Branding for the current user's client (resolved from JWT)
# ============================================================
@router.get("/me/branding", response_model=BrandingOut)
def get_my_branding(request: Request, db: Session = Depends(get_db)):
    """
    Return branding for the currently authenticated user's client.
    Public-ish: any authenticated user can fetch their tenant's branding.
    Returns an empty payload (defaults) if user has no client.
    """
    parsed = getattr(request.state, "user", None) or {}
    user_id = parsed.get("user_id") or parsed.get("sub")
    if not user_id:
        # unauthenticated → return empty defaults so SPA can still render
        return BrandingOut()

    user = db.get(UserModel, user_id)
    if not user or not user.client_id:
        return BrandingOut()

    client = db.get(Client, user.client_id)
    if not client:
        return BrandingOut()

    return BrandingOut(
        client_id=client.id,
        display_name=client.display_name or client.name,
        logo_url=_build_client_asset_url(client.id, "logo") if client.logo_filename else None,
        icon_url=_build_client_asset_url(client.id, "icon") if client.icon_filename else None,
        logo_scale=client.logo_scale,
        logo_offset_x=client.logo_offset_x,
        logo_offset_y=client.logo_offset_y,
        icon_scale=client.icon_scale,
        icon_offset_x=client.icon_offset_x,
        icon_offset_y=client.icon_offset_y,
        primary_color=client.primary_color,
        accent_color=client.accent_color,
        gradient_from=client.gradient_from,
        gradient_to=client.gradient_to,
    )


# ============================================================
#  Logo / Icon streaming + upload (super admin)
# ============================================================
@router.get("/{client_id}/logo")
def get_client_logo(client_id: str, db: Session = Depends(get_db)):
    client = db.get(Client, client_id)
    if not client or not client.logo_filename:
        raise HTTPException(404, "No logo")
    ext = client.logo_filename.rsplit(".", 1)[-1] if "." in client.logo_filename else "png"
    return _stream_minio_object(f"{CLIENTS_BRANDING_PREFIX}/{client.logo_filename}", ext)


@router.get("/{client_id}/icon")
def get_client_icon(client_id: str, db: Session = Depends(get_db)):
    client = db.get(Client, client_id)
    if not client or not client.icon_filename:
        raise HTTPException(404, "No icon")
    ext = client.icon_filename.rsplit(".", 1)[-1] if "." in client.icon_filename else "png"
    return _stream_minio_object(f"{CLIENTS_BRANDING_PREFIX}/{client.icon_filename}", ext)


@router.put("/{client_id}/logo", response_model=ClientOut)
def upload_client_logo(
    client_id: str,
    request: Request,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    parsed = getattr(request.state, "user", None) or {}
    roles = parsed.get("realm_access", {}).get("roles", [])
    if "admin" not in roles and "super_admin" not in roles:
        raise HTTPException(403, "Admin only")

    client = db.get(Client, client_id)
    if not client:
        raise HTTPException(404, "Client not found")

    filename = _upload_image_to_minio(file, CLIENTS_BRANDING_PREFIX)
    client.logo_filename = filename
    client.logo_scale = client.logo_scale or 100
    client.logo_offset_x = client.logo_offset_x or 0
    client.logo_offset_y = client.logo_offset_y or 0
    db.commit()
    db.refresh(client)
    return _serialize_client(client)


@router.put("/{client_id}/icon", response_model=ClientOut)
def upload_client_icon(
    client_id: str,
    request: Request,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    parsed = getattr(request.state, "user", None) or {}
    roles = parsed.get("realm_access", {}).get("roles", [])
    if "admin" not in roles and "super_admin" not in roles:
        raise HTTPException(403, "Admin only")

    client = db.get(Client, client_id)
    if not client:
        raise HTTPException(404, "Client not found")

    filename = _upload_image_to_minio(file, CLIENTS_BRANDING_PREFIX)
    client.icon_filename = filename
    client.icon_scale = client.icon_scale or 100
    client.icon_offset_x = client.icon_offset_x or 0
    client.icon_offset_y = client.icon_offset_y or 0
    db.commit()
    db.refresh(client)
    return _serialize_client(client)


@router.delete("/{client_id}/logo", response_model=ClientOut)
def delete_client_logo(client_id: str, request: Request, db: Session = Depends(get_db)):
    parsed = getattr(request.state, "user", None) or {}
    roles = parsed.get("realm_access", {}).get("roles", [])
    if "admin" not in roles and "super_admin" not in roles:
        raise HTTPException(403, "Admin only")

    client = db.get(Client, client_id)
    if not client:
        raise HTTPException(404, "Client not found")

    client.logo_filename = None
    client.logo_scale = None
    client.logo_offset_x = None
    client.logo_offset_y = None
    db.commit()
    db.refresh(client)
    return _serialize_client(client)


@router.delete("/{client_id}/icon", response_model=ClientOut)
def delete_client_icon(client_id: str, request: Request, db: Session = Depends(get_db)):
    parsed = getattr(request.state, "user", None) or {}
    roles = parsed.get("realm_access", {}).get("roles", [])
    if "admin" not in roles and "super_admin" not in roles:
        raise HTTPException(403, "Admin only")

    client = db.get(Client, client_id)
    if not client:
        raise HTTPException(404, "Client not found")

    client.icon_filename = None
    client.icon_scale = None
    client.icon_offset_x = None
    client.icon_offset_y = None
    db.commit()
    db.refresh(client)
    return _serialize_client(client)


# ============================================================
#  CRUD (existing) — extended with branding fields
# ============================================================
@router.post("/", response_model=ClientOut)
def create_client(req: ClientCreate, db: Session = Depends(get_db)):
    if req.id:
        existing = db.query(Client).filter(Client.id == req.id).first()
        if existing:
            raise HTTPException(409, "Client ID already exists")

    new_client = Client(
        id=req.id or str(uuid4()),
        name=req.name,
        prompt=req.prompt,
        selected_workspace_id=req.selected_workspace_id,
    )

    db.add(new_client)
    db.commit()
    db.refresh(new_client)
    return _serialize_client(new_client)


@router.get("/", response_model=list[ClientOut])
def list_clients(
    workspace_id: str | None = None,
    search: str | None = None,
    db: Session = Depends(get_db)
):
    agent_subq = db.query(
        Agent.client_id, func.count(Agent.id).label('agents')
    ).group_by(Agent.client_id).subquery()

    query = db.query(
        Client,
        func.count(UserModel.id).filter(UserModel.role == 'user').label('users'),
        func.count(UserModel.id).filter(UserModel.role == 'admin').label('admins'),
        func.coalesce(agent_subq.c.agents, 0).label('agents')
    ).outerjoin(UserModel, Client.id == UserModel.client_id) \
     .outerjoin(agent_subq, Client.id == agent_subq.c.client_id) \
     .group_by(Client.id, agent_subq.c.agents)

    if workspace_id:
        query = query.filter(Client.selected_workspace_id == workspace_id)

    if search:
        query = query.filter(Client.name.ilike(f"%{search}%"))

    results = []
    for client, users, admins, agents in query.all():
        results.append(_serialize_client(
            client,
            with_stats=True,
            users=users,
            admins=admins,
            agents=agents,
            projects=0,
        ))
    return results


@router.get("/{client_id}", response_model=ClientOut)
def get_client(client_id: str, db: Session = Depends(get_db)):
    client = db.query(Client).filter(Client.id == client_id).first()
    if not client:
        raise HTTPException(404, "Client not found")
    return _serialize_client(client)


@router.patch("/{client_id}", response_model=ClientOut)
def update_client(client_id: str, req: ClientUpdate, db: Session = Depends(get_db)):
    client = db.query(Client).filter(Client.id == client_id).first()
    if not client:
        raise HTTPException(404, "Client not found")

    data = req.dict(exclude_unset=True)
    for field, value in data.items():
        setattr(client, field, value)

    db.commit()
    db.refresh(client)
    return _serialize_client(client)


@router.delete("/{client_id}")
def delete_client(client_id: str, db: Session = Depends(get_db)):
    client = db.query(Client).filter(Client.id == client_id).first()
    if not client:
        raise HTTPException(404, "Client not found")

    db.delete(client)
    db.commit()

    return {"deleted": True, "client_id": client_id}
