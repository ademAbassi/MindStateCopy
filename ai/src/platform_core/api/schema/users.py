# ai/src/platform_core/api/schema/users.py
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
    default_workspace_id: str | None = None