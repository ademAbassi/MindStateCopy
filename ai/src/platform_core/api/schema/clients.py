# ai/src/platform_core/api/schema/clients.py
import re
from pydantic import BaseModel, Field, validator


HEX_COLOR_REGEX = r"^#(?:[0-9a-fA-F]{3}){1,2}$"


def _hex_or_none(v):
    if v in (None, ""):
        return None
    if not re.match(HEX_COLOR_REGEX, v):
        raise ValueError("color must be HEX (#RRGGBB or #RGB)")
    return v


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

    # Branding
    display_name: str | None = None
    logo_scale: int | None = None
    logo_offset_x: int | None = None
    logo_offset_y: int | None = None
    icon_scale: int | None = None
    icon_offset_x: int | None = None
    icon_offset_y: int | None = None
    primary_color: str | None = None
    accent_color: str | None = None
    gradient_from: str | None = None
    gradient_to: str | None = None

    @validator("prompt")
    def validate_prompt(cls, v):
        return _hex_or_none(v)

    @validator("primary_color", "accent_color", "gradient_from", "gradient_to")
    def validate_branding_color(cls, v):
        return _hex_or_none(v)

    @validator("logo_scale", "icon_scale")
    def validate_asset_scale(cls, v):
        if v is None:
            return v
        if v < 40 or v > 220:
            raise ValueError("asset scale must be between 40 and 220")
        return v

    @validator("logo_offset_x", "icon_offset_x")
    def validate_asset_offset_x(cls, v):
        if v is None:
            return v
        if v < -160 or v > 160:
            raise ValueError("asset horizontal offset must be between -160 and 160")
        return v

    @validator("logo_offset_y", "icon_offset_y")
    def validate_asset_offset_y(cls, v):
        if v is None:
            return v
        if v < -80 or v > 80:
            raise ValueError("asset vertical offset must be between -80 and 80")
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

    # Branding
    display_name: str | None = None
    logo_url: str | None = None       # backend-proxied URL when logo uploaded
    icon_url: str | None = None       # backend-proxied URL when icon uploaded
    logo_scale: int | None = None
    logo_offset_x: int | None = None
    logo_offset_y: int | None = None
    icon_scale: int | None = None
    icon_offset_x: int | None = None
    icon_offset_y: int | None = None
    primary_color: str | None = None
    accent_color: str | None = None
    gradient_from: str | None = None
    gradient_to: str | None = None

    class Config:
        orm_mode = True


class BrandingOut(BaseModel):
    """Public-ish branding payload returned for the current user's tenant."""
    client_id: str | None = None
    display_name: str | None = None
    logo_url: str | None = None
    icon_url: str | None = None
    logo_scale: int | None = None
    logo_offset_x: int | None = None
    logo_offset_y: int | None = None
    icon_scale: int | None = None
    icon_offset_x: int | None = None
    icon_offset_y: int | None = None
    primary_color: str | None = None
    accent_color: str | None = None
    gradient_from: str | None = None
    gradient_to: str | None = None
