
from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict
import os


load_dotenv()

class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""
    
    model_config = SettingsConfigDict(
        env_file="ai/.env",  
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    
    OPENAI_API_KEY_GOVFLOW: str
    model_name: str = "gpt-4.1-mini"
    DATABASE_URL: str


settings = Settings()
print(f"OPENAI_API_KEY_GOVFLOW: , model_name {settings.model_name}")

