# ai/src/generic_agents/services/llm_gateway.py
"""
LLM Gateway - Centralized gateway for LLM calls with cost computation and tracking.

This gateway provides:
- Unified interface for all LLM providers (OpenAI, Anthropic, xAI)
- Automatic cost computation based on model pricing
- Usage tracking and logging to database
- Model selection and validation
"""

import os
from datetime import datetime
from typing import Optional, Dict, Any, List
from dotenv import load_dotenv

from langchain_openai import ChatOpenAI
from langchain_anthropic import ChatAnthropic
from langchain_xai import ChatXAI
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import BaseMessage
from sqlalchemy.orm import Session

from ai.src.utils.cost import calculate_cost
from ai.src.platform_core.db.models import LlmUsage
from ai.src.generic_agents.services.llm_factory import (
    is_openai_model, is_claude_model, is_grok_model, is_nebius_model
)
from ai.src.generic_agents.api.routes.llms import AVAILABLE_MODELS

load_dotenv()

# API Keys
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_GENERIC_AGENT")
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY")
XAI_API_KEY = os.getenv("XAI_API_KEY")
NEBIUS_API_KEY = os.getenv("NEBIUS_API_KEY")
NEBIUS_BASE_URL = "https://api.tokenfactory.nebius.com/v1/"


class LLMGateway:
    """
    Centralized LLM Gateway with cost computation and tracking.
    
    Features:
    - Model validation and selection
    - Automatic cost calculation
    - Usage logging to database
    - Support for multiple LLM providers
    """
    
    def __init__(self, db_session: Optional[Session] = None):
        """
        Initialize the LLM Gateway.
        
        Args:
            db_session: Optional SQLAlchemy session for usage tracking
        """
        self.db_session = db_session
        
    def validate_model(self, model: str) -> bool:
        """
        Validate that the model is available and supported.
        
        Args:
            model: Model name to validate
            
        Returns:
            bool: True if model is valid, False otherwise
        """
        return model in AVAILABLE_MODELS
    
    def get_model_provider(self, model: str) -> str:
        """
        Determine the provider for a given model.
        
        Args:
            model: Model name
            
        Returns:
            str: Provider name ('openai', 'anthropic', 'xai', or 'unknown')
        """
        if is_openai_model(model):
            return "openai"
        elif is_claude_model(model):
            return "anthropic"
        elif is_grok_model(model):
            return "xai"
        elif is_nebius_model(model):
            return "nebius"
        else:
            return "unknown"
    
    def create_llm_instance(self, model: str, temperature: float = 0.7, streaming: bool = True) -> BaseChatModel:
        """
        Create an LLM instance for the specified model.
        
        Args:
            model: Model name
            temperature: Temperature for LLM (0.0-1.0)
            streaming: Whether to enable streaming
            
        Returns:
            BaseChatModel: LLM instance
            
        Raises:
            ValueError: If model is not supported
        """
        if not self.validate_model(model):
            raise ValueError(f"Model {model} is not available or supported")
        
        provider = self.get_model_provider(model)
        
        if provider == "openai":
            return ChatOpenAI(
                model=model,
                api_key=OPENAI_API_KEY,
                temperature=temperature,
                streaming=streaming,
            )
        elif provider == "anthropic":
            return ChatAnthropic(
                model=model,
                api_key=ANTHROPIC_API_KEY,
                temperature=temperature,
                streaming=streaming,
            )
        elif provider == "xai":
            return ChatXAI(
                model=model,
                api_key=XAI_API_KEY,
                temperature=temperature,
                streaming=streaming,
            )
        elif provider == "nebius":
            return ChatOpenAI(
                model=model,
                api_key=NEBIUS_API_KEY,
                base_url=NEBIUS_BASE_URL,
                temperature=temperature,
                streaming=streaming,
            )
        else:
            # Default to OpenAI for backward compatibility
            return ChatOpenAI(
                model=model,
                api_key=OPENAI_API_KEY,
                temperature=temperature,
                streaming=streaming,
            )
    
    def compute_cost(self, model: str, input_tokens: int, output_tokens: int) -> float:
        """
        Compute the cost for an LLM call based on token usage.
        
        Args:
            model: Model name
            input_tokens: Number of input tokens
            output_tokens: Number of output tokens
            
        Returns:
            float: Cost in USD
        """
        return calculate_cost(model, input_tokens, output_tokens)
    
    def log_usage(self, user_id: str, model: str, usage_type: str, 
                  input_tokens: int, output_tokens: int, cost_usd: float):
        """
        Log LLM usage to the database.
        
        Args:
            user_id: User ID
            model: Model name
            usage_type: Type of usage ('chat' or 'embedding')
            input_tokens: Number of input tokens
            output_tokens: Number of output tokens
            cost_usd: Cost in USD
            
        Returns:
            LlmUsage: Created usage record (if db_session is available)
        """
        if not self.db_session:
            return None
        
        usage_record = LlmUsage(
            user_id=user_id,
            model=model,
            usage_type=usage_type,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            cost_usd=cost_usd,
            timestamp=datetime.utcnow()
        )
        
        self.db_session.add(usage_record)
        self.db_session.commit()
        
        return usage_record
    
    def invoke_llm(self, 
                   user_id: str, 
                   model: str, 
                   messages: List[BaseMessage], 
                   usage_type: str = "chat",
                   temperature: float = 0.7,
                   streaming: bool = True,
                   **kwargs) -> Dict[str, Any]:
        """
        Invoke an LLM with automatic cost computation and usage tracking.
        
        Args:
            user_id: User ID for tracking
            model: Model name
            messages: List of messages for the LLM
            usage_type: Type of usage ('chat' or 'embedding')
            temperature: Temperature for LLM
            streaming: Whether to enable streaming
            **kwargs: Additional arguments for LLM invocation
            
        Returns:
            Dict containing:
            - 'response': LLM response
            - 'model': Model used
            - 'input_tokens': Input token count
            - 'output_tokens': Output token count
            - 'cost_usd': Cost in USD
            - 'usage_record': Database usage record (if available)
            
        Raises:
            ValueError: If model is not supported
        """
        # Create LLM instance
        llm = self.create_llm_instance(model, temperature, streaming)
        
        # Invoke LLM
        response = llm.invoke(messages, **kwargs)
        
        # Extract token usage (this depends on the LLM provider's response format)
        input_tokens = 0
        output_tokens = 0
        
        # Try to get token usage from response
        if hasattr(response, 'usage_metadata'):
            # LangChain format
            usage_metadata = response.usage_metadata
            input_tokens = usage_metadata.get('input_tokens', 0)
            output_tokens = usage_metadata.get('output_tokens', 0)
        elif hasattr(response, 'response_metadata') and 'token_usage' in response.response_metadata:
            # OpenAI format
            token_usage = response.response_metadata['token_usage']
            input_tokens = token_usage.get('prompt_tokens', 0)
            output_tokens = token_usage.get('completion_tokens', 0)
        
        # Compute cost
        cost_usd = self.compute_cost(model, input_tokens, output_tokens)
        
        # Log usage
        usage_record = None
        if self.db_session:
            usage_record = self.log_usage(
                user_id=user_id,
                model=model,
                usage_type=usage_type,
                input_tokens=input_tokens,
                output_tokens=output_tokens,
                cost_usd=cost_usd
            )
        
        return {
            'response': response,
            'model': model,
            'input_tokens': input_tokens,
            'output_tokens': output_tokens,
            'cost_usd': cost_usd,
            'usage_record': usage_record
        }
    
    def get_available_models(self) -> List[str]:
        """
        Get list of available models.
        
        Returns:
            List[str]: Available model names
        """
        return AVAILABLE_MODELS.copy()
    
    def get_model_cost_info(self, model: str) -> Dict[str, Any]:
        """
        Get cost information for a specific model.
        
        Args:
            model: Model name
            
        Returns:
            Dict containing cost information
        """
        if not self.validate_model(model):
            raise ValueError(f"Model {model} is not available")
        
        # Get pricing from cost utility
        from ai.src.utils.cost import PRICES
        prices = PRICES.get(model, {"input": 0.0, "output": 0.0})
        
        return {
            'model': model,
            'provider': self.get_model_provider(model),
            'input_cost_per_1m_tokens': prices.get('input', 0.0) * 1_000_000,
            'output_cost_per_1m_tokens': prices.get('output', 0.0) * 1_000_000,
            'input_cost_per_token': prices.get('input', 0.0),
            'output_cost_per_token': prices.get('output', 0.0)
        }


# Singleton instance for convenience
gateway = LLMGateway()