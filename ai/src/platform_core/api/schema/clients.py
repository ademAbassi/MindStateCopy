# ai/src/platform_core/api/schema/clients.py
import re
from pydantic import BaseModel, Field, validator


HEX_COLOR_REGEX = r"^#(?:[0-9a-fA-F]{3}){1,2}$"


class ClientCreate(BaseModel):
    id: str | None = None
    name: str = Field(..., min_length=2)
    prompt: str = Field(..., description="HEX color")
    selected_workspace_id: str | None = None

    @validator("prompt")
    def validate_color(cls, v):
        if not re.match(HEX_COLOR_REGEX, v):
            raise ValueError("prompt must be HEX (#RRGGBB)")
        return v


class ClientUpdate(BaseModel):
    name: str | None = None
    prompt: str | None = None
    selected_workspace_id: str | None = None

    @validator("prompt")
    def validate_color(cls, v):
        if v and not re.match(HEX_COLOR_REGEX, v):
            raise ValueError("prompt must be HEX (#RRGGBB)")
        return v


class ClientOut(BaseModel):
    id: str
    name: str
    prompt: str
    selected_workspace_id: str | None
    users: int | None = 0
    agents: int | None = 0
    admins: int | None = 0
    projects: int | None = 0

    class Config:
        orm_mode = True