
from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict
import os

# Charger explicitement les variables d'environnement avant l'initialisation de la classe Settings
load_dotenv()

class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""
    
    model_config = SettingsConfigDict(
        env_file=".env",  # Assurez-vous que .env est au bon endroit
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Les variables d'environnement sont maintenant chargées dans l'environnement
    OPENAI_API_KEY_GOVFLOW: str
    model_name: str = "gpt-4.1-mini"
    DATABASE_URL: str

# Tester si l'instance `settings` est bien initialisée
settings = Settings()
print(f"OPENAI_API_KEY_GOVFLOW: , model_name {settings.model_name}")

