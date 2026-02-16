# ai/src/platform_core/api/schema/profile.py
from pydantic import BaseModel


class Profile(BaseModel):
    user_id: str
    display_name: str | None = None
    locale: str | None = "en"
    notifications_enabled: bool = True
    default_workspace_id: str | None = None
    default_agent_id: str | None = None
    default_model: str | None = None
    prefer_original_language: bool | None = True