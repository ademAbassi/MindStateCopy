# ai/src/agents/config/settings.py
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file="ai/.env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    OPENAI_API_KEY_COPILOT_AGENT: str = ""
    model_name: str = "gpt-4.1-mini"

    # Database
    DATABASE_URL: str 

settings = Settings()
