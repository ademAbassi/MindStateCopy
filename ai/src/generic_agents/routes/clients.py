# ai/src/generic_agents/routes/clients.py
import re
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session
from uuid import uuid4
from ai.src.data.db import get_db
from ai.src.data.models import Client

router = APIRouter(prefix="/clients", tags=["Clients"])

HEX_COLOR_REGEX = r"^#(?:[0-9a-fA-F]{3}){1,2}$"


# ============================
# Pydantic Schemas
# ============================

class ClientCreate(BaseModel):
    id: str | None = None
    name: str = Field(..., min_length=2)
    prompt: str = Field(..., description="HEX color")
    selected_workspace_id: str | None = None

    @field_validator("prompt")
    def validate_color(self, v):
        if not re.match(HEX_COLOR_REGEX, v):
            raise ValueError("prompt must be HEX (#RRGGBB)")
        return v


class ClientUpdate(BaseModel):
    name: str | None = None
    prompt: str | None = None
    selected_workspace_id: str | None = None

    @field_validator("prompt")
    def validate_color(self, v):
        if v and not re.match(HEX_COLOR_REGEX, v):
            raise ValueError("prompt must be HEX (#RRGGBB)")
        return v


class ClientOut(BaseModel):
    id: str
    name: str
    prompt: str
    selected_workspace_id: str | None

    class Config:
        orm_mode = True


# ============================
# CRUD
# ============================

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
        selected_workspace_id=req.selected_workspace_id
    )

    db.add(new_client)
    db.commit()
    db.refresh(new_client)
    return new_client


@router.get("/", response_model=list[ClientOut])
def list_clients(
    workspace_id: str | None = None,
    search: str | None = None,
    db: Session = Depends(get_db)
):
    query = db.query(Client)

    if workspace_id:
        query = query.filter(Client.selected_workspace_id == workspace_id)

    if search:
        query = query.filter(Client.name.ilike(f"%{search}%"))

    return query.all()


@router.get("/{client_id}", response_model=ClientOut)
def get_client(client_id: str, db: Session = Depends(get_db)):
    client = db.query(Client).filter(Client.id == client_id).first()
    if not client:
        raise HTTPException(404, "Client not found")
    return client


@router.patch("/{client_id}", response_model=ClientOut)
def update_client(client_id: str, req: ClientUpdate, db: Session = Depends(get_db)):
    client = db.query(Client).filter(Client.id == client_id).first()
    if not client:
        raise HTTPException(404, "Client not found")

    if req.name is not None:
        client.name = req.name
    if req.prompt is not None:
        client.prompt = req.prompt
    if req.selected_workspace_id is not None:
        client.selected_workspace_id = req.selected_workspace_id

    db.commit()
    db.refresh(client)
    return client


@router.delete("/{client_id}")
def delete_client(client_id: str, db: Session = Depends(get_db)):
    client = db.query(Client).filter(Client.id == client_id).first()
    if not client:
        raise HTTPException(404, "Client not found")

    db.delete(client)
    db.commit()

    return {"deleted": True, "client_id": client_id}