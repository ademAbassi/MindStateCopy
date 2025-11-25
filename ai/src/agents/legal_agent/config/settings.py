from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Legal Agent Configuration Settings"""

    model_config = SettingsConfigDict(
        env_file="ai/.env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # OpenAI Configuration
    OPENAI_API_KEY_LEGAL: str
    model_name: str = "gpt-4.1-mini"

    # Database
    DATABASE_URL: str

    # Vector Database
    QDRANT_URL: str
    QDRANT_COLLECTION: str
    QDRANT_API_KEY: str


    # Object Storage (MinIO)
    MINIO_URL: str
    MINIO_ACCESS_KEY: str
    MINIO_SECRET_KEY: str
    MINIO_BUCKET: str = "mindstate"
    MINIO_SECURE: bool = False

    # Agent Configuration
    max_iterations: int = 10
    early_stopping_method: str = "generate"
    verbose: bool = True


settings = Settings()
