# ai/src/agents/config/settings.py
from typing import ClassVar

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

    openai_api_key_recruiter: str
    model_name: str = "gpt-4.1-mini"

    # Database
    DATABASE_URL: str

    # Base directory for storing files
    BASE_DIR: ClassVar[Path] = Path("ai/src/agents/recruiter/storage") # TODO use minio storage
    JD_DIR: ClassVar[Path] = BASE_DIR / "jds"
    CV_DIR: ClassVar[Path] = BASE_DIR / "cvs"


settings = Settings()
