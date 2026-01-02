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
    # Separate tools for distinct tasks (matching govflow behavior)
    ENABLE_CLASSIFICATION_TOOL: bool = True  # Task 1: classify_document
    ENABLE_SUMMARY_TOOL: bool = True          # Task 2: summarize_document
    ENABLE_FISCAL_DOCUMENT_TOOL: bool = True  # Task 3: execute_tax_control
    ENABLE_GENERAL_QA_TOOL: bool = True       # Task 4: answer_question
    
    # Disabled tools
    ENABLE_COMPANY_SEARCH_TOOL: bool = False
    ENABLE_TAX_CONTROL_TOOL: bool = False  # Use fiscal_document_tool instead


settings = Settings()
