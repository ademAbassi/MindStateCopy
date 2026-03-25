from datetime import datetime
from typing import Optional
from ai.src.platform_core.db.models import UserCreate
from pydantic import BaseModel, EmailStr



class UserIn(UserCreate):
    email: EmailStr

class AdminCreateUser(BaseModel):
    first_name: str
    last_name: str
    email: EmailStr
    phone: str | None = None
    password: str
    role: str
    prefer_original_language: bool | None = True
    client_id: str | None = None

class UserOut(BaseModel):
    id: str
    first_name: str | None = None
    last_name: str | None = None
    email: EmailStr | None = None
    phone: str | None = None
    job_title: str | None = None
    prompt: str | None = None
    selected_agent: str | None = None
    status: str | None = None
    created_at: datetime | None = None
    last_connection: datetime | None = None
    prefer_original_language: bool | None = None
    plan: str | None = None

    class Config:
        orm_mode = True

class AdminUpdateUser(BaseModel):
    first_name: str | None = None
    last_name: str | None = None
    email: EmailStr | None = None
    phone: str | None = None
    password: str | None = None
    role: str | None = None
    default_workspace_id: str | None = None
    job_title: str | None = None
    prefer_original_language: bool | None = None
    costs_limit: float | None = None