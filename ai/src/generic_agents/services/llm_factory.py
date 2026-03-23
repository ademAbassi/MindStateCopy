# ai/src/generic_agents/services/llm_factory.py
import os
from dotenv import load_dotenv

from langchain_openai import ChatOpenAI
from langchain_anthropic import ChatAnthropic
from langchain_xai import ChatXAI
from langchain_core.language_models.chat_models import BaseChatModel

from ..utils.logger import log

load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_GENERIC_AGENT")
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY")
XAI_API_KEY = os.getenv("XAI_API_KEY")
NEBIUS_API_KEY = os.getenv("NEBIUS_API_KEY")

NEBIUS_BASE_URL = "https://api.tokenfactory.nebius.com/v1/"

# Model prefix mappings
OPENAI_PREFIXES = ("gpt-",)
ANTHROPIC_PREFIXES = ("claude-",)
XAI_PREFIXES = ("grok-",)
# Nebius models use their full org/model IDs
NEBIUS_PREFIXES = (
    "deepseek-ai/", "meta-llama/", "Qwen/", "google/", "mistralai/",
    "nvidia/", "NousResearch/", "MiniMaxAI/", "moonshotai/",
    "openai/gpt-oss", "zai-org/", "PrimeIntellect/",
)


def is_claude_model(model: str) -> bool:
    """Check if model is a Claude/Anthropic model."""
    return model.startswith(ANTHROPIC_PREFIXES)


def is_openai_model(model: str) -> bool:
    """Check if model is an OpenAI model."""
    return model.startswith(OPENAI_PREFIXES)


def is_grok_model(model: str) -> bool:
    """Check if model is a Grok/xAI model."""
    return model.startswith(XAI_PREFIXES)


def is_nebius_model(model: str) -> bool:
    """Check if model is a Nebius Token Factory model."""
    return model.startswith(NEBIUS_PREFIXES)


def get_llm(
    model: str,
    temperature: float = 0.7,
    streaming: bool = True,
) -> BaseChatModel:
    """ Factory function to create LLM instance based on model name """
    if is_openai_model(model):
        log.info(f"[LLM_FACTORY] Creating OpenAI LLM: {model}")
        return ChatOpenAI(
            model=model,
            api_key=OPENAI_API_KEY,
            temperature=temperature,
            streaming=streaming,
        )

    elif is_claude_model(model):
        log.info(f"[LLM_FACTORY] Creating Anthropic LLM: {model}")
        return ChatAnthropic(
            model=model,
            api_key=ANTHROPIC_API_KEY,
            temperature=temperature,
            streaming=streaming,
        )

    elif is_grok_model(model):
        log.info(f"[LLM_FACTORY] Creating xAI Grok LLM: {model}")
        return ChatXAI(
            model=model,
            api_key=XAI_API_KEY,
            temperature=temperature,
            streaming=streaming,
        )

    elif is_nebius_model(model):
        log.info(f"[LLM_FACTORY] Creating Nebius Token Factory LLM: {model}")
        return ChatOpenAI(
            model=model,
            api_key=NEBIUS_API_KEY,
            base_url=NEBIUS_BASE_URL,
            temperature=temperature,
            streaming=streaming,
        )

    else:
        # Default to OpenAI for unknown prefixes (backward compatibility)
        log.info(f"[LLM_FACTORY] Unknown model prefix, defaulting to OpenAI: {model}")
        return ChatOpenAI(
            model=model,
            api_key=OPENAI_API_KEY,
            temperature=temperature,
            streaming=streaming,
        )
