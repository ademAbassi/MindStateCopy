from datetime import datetime
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.data.models import UserCreate, UserModel

router = APIRouter(prefix="/users", tags=["Users"])


class UserIn(UserCreate):
    email: EmailStr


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
