# ai/src/platform_core/routes/clients.py
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from uuid import uuid4

from ai.src.data.db import get_db
from ai.src.platform_core.api.schema.clients import ClientOut, ClientCreate, ClientUpdate
from ai.src.platform_core.db.models import Client, UserModel, Agent, Workspace


router = APIRouter(prefix="/clients", tags=["Clients"])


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
    query = db.query(
        Client,
        func.count(UserModel.id).filter(UserModel.role == 'user').label('users'),
        func.count(UserModel.id).filter(UserModel.role == 'admin').label('admins'),
    ).outerjoin(UserModel, Client.id == UserModel.client_id).group_by(Client.id)

    # Note: Projects/Agents would require subqueries, or we can query separately & combine.
    # To keep it completely in one query:
    
    agent_subq = db.query(Agent.client_id, func.count(Agent.id).label('agents')).group_by(Agent.client_id).subquery()
    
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
        client_out = client.__dict__
        client_out['users'] = users
        client_out['admins'] = admins
        client_out['agents'] = agents
        # Placeholder for projects until workspace counting is requested
        client_out['projects'] = 0 
        results.append(client_out)

    return results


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