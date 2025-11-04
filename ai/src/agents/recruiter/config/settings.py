# ai/src/agents/config/settings.py
from pydantic_settings import BaseSettings, SettingsConfigDict
from pathlib import Path


class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    openai_api_key: str
    model_name: str = "gpt-4.1-mini"

    # Database
    DATABASE_URL: str = "postgresql://localhost:5432/mindstate_dev"

    # Base directory for storing files
    BASE_DIR = Path("ai/src/agents/recruiter/storage")
    CV_DIR = BASE_DIR / "cvs"
    JD_DIR = BASE_DIR / "jds"

    # Matching Thresholds
    CATEGORY_MATCH_THRESHOLD: float = 0.5  # Minimum to pass pre-filter


settings = Settings()
