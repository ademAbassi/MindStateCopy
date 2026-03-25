from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class ContactCreate(BaseModel):
    user_id: str = Field(alias="userId")
    name: Optional[str] = None
    email: str
    company: Optional[str] = None
    label: Optional[str] = None

    class Config:
        populate_by_name = True


class ContactUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    company: Optional[str] = None
    label: Optional[str] = None


class ContactOut(BaseModel):
    id: int
    user_id: str
    name: Optional[str] = None
    email: str
    company: Optional[str] = None
    label: Optional[str] = None
    usage_count: int = 0
    last_used_at: Optional[datetime] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
