"""Application configuration loaded from environment variables.

Uses field aliases so we read the platform's existing env vars (NEBIUS_API_KEY, etc.)
without relying on the platform-wide LLM_PROVIDER (which is "openai" for other agents).
For amennet-specific overrides, AMENNET_* aliases are also accepted.
"""
from pydantic import Field, AliasChoices
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore", case_sensitive=False)

    # LLM provider — defaults to "nebius" for amennet (Qwen).
    # Can be overridden by AMENNET_LLM_PROVIDER (NOT by the global LLM_PROVIDER, which is platform-wide).
    llm_provider: str = Field(
        default="nebius",
        validation_alias=AliasChoices("AMENNET_LLM_PROVIDER", "amennet_llm_provider"),
    )

    nebius_api_key: str = Field(
        default="",
        validation_alias=AliasChoices("NEBIUS_API_KEY", "nebius_api_key"),
    )
    nebius_base_url: str = Field(
        default="https://api.tokenfactory.nebius.com/v1/",
        validation_alias=AliasChoices("NEBIUS_BASE_URL", "nebius_base_url"),
    )
    nebius_model: str = Field(
        default="Qwen/Qwen3-235B-A22B-Instruct-2507",
        validation_alias=AliasChoices("AMENNET_NEBIUS_MODEL", "amennet_nebius_model"),
    )
    openai_api_key: str = Field(
        default="",
        validation_alias=AliasChoices("OPENAI_API_KEY", "openai_api_key"),
    )
    anthropic_api_key: str = Field(
        default="",
        validation_alias=AliasChoices("ANTHROPIC_API_KEY", "anthropic_api_key"),
    )

    # Amennet's own demo JWT — independent from the platform's Keycloak token.
    jwt_secret: str = Field(
        default="amennet-demo-secret-change-in-prod",
        validation_alias=AliasChoices("AMENNET_JWT_SECRET", "amennet_jwt_secret"),
    )
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60
    otp_demo_code: str = Field(
        default="123456",
        validation_alias=AliasChoices("AMENNET_OTP_DEMO_CODE", "amennet_otp_demo_code"),
    )

    app_env: str = "development"
    cors_origins: str = "http://localhost:5173,http://localhost:3000"
    log_level: str = "INFO"

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
