from fastapi import APIRouter, HTTPException
from ai.src.data.db import database, users
from ai.src.data.models import UserCreate

router = APIRouter(prefix="/users", tags=["Users"])

@router.post("/")
async def create_user(user: UserCreate):
    exists = await database.fetch_one(users.select().where(users.c.id == user.id))
    if exists:
        raise HTTPException(status_code=400, detail="User exists")
    await database.execute(users.insert().values(id=user.id, name=user.name, prompt=user.prompt))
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