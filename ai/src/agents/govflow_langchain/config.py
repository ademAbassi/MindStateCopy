"""
GovFlow LangChain Configuration

Uses same settings approach as original GovFlow.
"""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration settings for GovFlow LangChain Agent"""
    
    model_config = SettingsConfigDict(
        env_file="ai/.env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )
    
    # OpenAI Configuration (same as original govflow)
    OPENAI_API_KEY_GOVFLOW: str
    model_name: str = "gpt-4o-mini"
    
    # Database Configuration (same as original govflow)
    DATABASE_URL: str
    
    # Agent Configuration
    AGENT_TEMPERATURE: int = 0  # Deterministic for production
    AGENT_MAX_ITERATIONS: int = 10
    AGENT_VERBOSE: bool = True  # For debugging
    
    # Chat History Table 
    CHAT_HISTORY_TABLE: str = "govflow_history"
    
    # Tool Configuration
    ENABLE_CLASSIFICATION_TOOL: bool = True
    ENABLE_SUMMARY_TOOL: bool = True
    ENABLE_COMPANY_SEARCH_TOOL: bool = True
    ENABLE_TAX_CONTROL_TOOL: bool = True
    ENABLE_GENERAL_QA_TOOL: bool = True


settings = Settings()
