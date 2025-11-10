from datetime import datetime

from fastapi import APIRouter, HTTPException
from ai.src.data.db import database, users
from ai.src.data.models import User

router = APIRouter(prefix="/users", tags=["Users"])

@router.post("/")
async def create_user(user: User):
    exists = await database.fetch_one(users.select().where(users.c.email == user.email))
    if exists:
        raise HTTPException(status_code=400, detail="User already exists")

    await database.execute(
        users.insert().values(
            id=user.id,
            first_name=user.first_name,
            last_name=user.last_name,
            email=user.email,
            phone=user.phone,
            prompt=user.prompt,
            selected_agent=user.selected_agent,
            status="offline",
            last_connection=datetime.utcnow()
        )
    )

    return {"message": "created", "user_id": user.id}

@router.get("/{user_id}")
async def get_user(user_id: str):
    result = await database.fetch_one(users.select().where(users.c.id == user_id))
    if not result:
        raise HTTPException(status_code=404, detail="User not found")
    return dict(result)

# ✅ NEW: Get all users
@router.get("")
async def list_users():
    results = await database.fetch_all(users.select())
    return {"users": [dict(r) for r in results]}

@router.put("/{user_id}/status")
async def update_status(user_id: str, status: str):
    result = await database.fetch_one(users.select().where(users.c.id == user_id))
    if not result:
        raise HTTPException(status_code=404, detail="User not found")
    await database.execute(
        users.update()
        .where(users.c.id == user_id)
        .values(status=status, last_connection=datetime.utcnow())
    )
    return {"ok": True, "user_id": user_id, "status": status}