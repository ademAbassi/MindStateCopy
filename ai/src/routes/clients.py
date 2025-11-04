from fastapi import APIRouter, HTTPException
from ai.src.data.db import database, clients
from ai.src.data.models import ClientCreate

router = APIRouter(prefix="/clients", tags=["Clients"])

@router.post("/")
async def create_client(client: ClientCreate):
    exists = await database.fetch_one(clients.select().where(clients.c.id == client.id))
    if exists:
        raise HTTPException(status_code=400, detail="Client exists")
    await database.execute(clients.insert().values(id=client.id, name=client.name, prompt=client.prompt))
    return {"message": "created", "client_id": client.id}

@router.get("/{client_id}")
async def get_client(client_id: str):
    result = await database.fetch_one(clients.select().where(clients.c.id == client_id))
    if not result:
        raise HTTPException(status_code=404, detail="Client not found")
    return dict(result)
