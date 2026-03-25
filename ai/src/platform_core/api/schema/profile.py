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

    # Connectors
    connector_outlook: bool | None = False
    connector_teams: bool | None = False
    connector_sharepoint: bool | None = False
    connector_slack: bool | None = False
    connector_github: bool | None = False
    connector_google_drive: bool | None = False
    connector_gmail: bool | None = False