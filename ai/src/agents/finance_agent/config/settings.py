# ai/src/agents/finance_agent/config/settings.py
from typing import ClassVar

from pydantic_settings import BaseSettings, SettingsConfigDict
from pathlib import Path


class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file="ai/.env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    OPENAI_API_KEY_INSIGHT: str = ""
    model_name: str = "gpt-4.1-mini"

    # Database
    DATABASE_URL: str = ""

    # File Storage Paths
    BASE_DIR: ClassVar[Path] = Path("outputs") 
    INSIGHT_PDF_PATH: Path = Path("reports") 

    @property
    def insight_pdf_dir(self) -> Path:
        """Resolved, absolute PDF directory (created if missing)."""
        pdf_dir = (self.BASE_DIR / self.INSIGHT_PDF_PATH).resolve()
        pdf_dir.mkdir(parents=True, exist_ok=True)
        return pdf_dir

settings = Settings()
