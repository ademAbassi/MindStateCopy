from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Legal Agent Configuration Settings"""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # OpenAI Configuration
    OPENAI_API_KEY_LEGAL: str
    model_name: str = "gpt-4o-mini"
    temperature: float = 0.7
    max_tokens: int = 2000

    # Database
    DATABASE_URL: str

    # Vector Database
    QDRANT_URL: str = "http://localhost:6333"
    QDRANT_COLLECTION: str = "legal_embeddings"
    QDRANT_API_KEY: str = ""

    # Embedding Configuration
    EMBEDDING_MODEL: str = "text-embedding-3-small"
    EMBEDDING_DIM: int = 1536

    # Object Storage (MinIO)
    MINIO_URL: str = "localhost:9000"
    MINIO_ACCESS_KEY: str = "minioadmin"
    MINIO_SECRET_KEY: str = "minioadmin"
    MINIO_BUCKET: str = "mindstate"
    MINIO_SECURE: bool = False

    # Agent Configuration
    max_iterations: int = 10
    early_stopping_method: str = "generate"
    verbose: bool = True


settings = Settings()
