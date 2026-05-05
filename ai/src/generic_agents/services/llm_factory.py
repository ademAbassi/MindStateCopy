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
MINIMAX_API_KEY = os.getenv("MINIMAX_API_KEY")

NEBIUS_BASE_URL = "https://api.tokenfactory.nebius.com/v1/"
MINIMAX_BASE_URL = "https://api.minimax.io/v1"

# ── MindState alias models → real model IDs ────────────────────
MINDSTATE_ALIASES: dict[str, str] = {
    "mindstate-ai/education": "Qwen/Qwen3-235B-A22B-Thinking-2507",
    "mindstate-ai/pro": "MiniMax-M2.7-highspeed",
}

# ── Nebius model-specific tuning ──────────────────────────────────────
# Qwen Thinking models need lower temp + higher max_tokens for reasoning
NEBIUS_MODEL_OVERRIDES: dict[str, dict] = {
    "Qwen/Qwen3.5-397B-A17B-fast": {          # Nova — flagship fast MoE (397B total / 17B active)
        "temperature": 0.55,
        "max_tokens": 12288,
        "request_timeout": 180,
    },
    "Qwen/Qwen3-235B-A22B-Thinking-2507": {   # Apex
        "temperature": 0.6,
        "max_tokens": 16384,
    },
    "Qwen/Qwen3-30B-A3B-Instruct-2507": {     # Swift
        "temperature": 0.5,
        "max_tokens": 8192,
    },
    "mindstate-ai/education": {                # Education (via Apex)
        "temperature": 0.4,
        "max_tokens": 16384,
        "request_timeout": 300,             # Thinking model needs more time
    },
}

# Model prefix mappings
OPENAI_PREFIXES = ("gpt-",)
ANTHROPIC_PREFIXES = ("claude-",)
XAI_PREFIXES = ("grok-",)
MINIMAX_PREFIXES = ("MiniMax-",)
# Nebius models use their full org/model IDs
NEBIUS_PREFIXES = (
    "deepseek-ai/", "meta-llama/", "Qwen/", "google/", "mistralai/",
    "nvidia/", "NousResearch/", "moonshotai/",
    "openai/gpt-oss", "zai-org/", "PrimeIntellect/",
    "mindstate-ai/",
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


def is_minimax_model(model: str) -> bool:
    """Check if model is a MiniMax model."""
    return model.startswith(MINIMAX_PREFIXES)


def is_nebius_model(model: str) -> bool:
    """Check if model is a Nebius Token Factory model."""
    return model.startswith(NEBIUS_PREFIXES)


def get_llm(
    model: str,
    temperature: float = 0.7,
    streaming: bool = True,
) -> BaseChatModel:
    """ Factory function to create LLM instance based on model name """
    
    # Check if this is a MindState alias that maps to MiniMax
    if model in MINDSTATE_ALIASES and MINDSTATE_ALIASES[model].startswith("MiniMax-"):
        real_model = MINDSTATE_ALIASES[model]
        log.info(f"[LLM_FACTORY] Creating MiniMax LLM via MindState alias: {model} → {real_model}")
        return ChatOpenAI(
            model=real_model,
            api_key=MINIMAX_API_KEY,
            base_url=MINIMAX_BASE_URL,
            temperature=temperature,
            streaming=streaming,
            stream_usage=True,
        )
    
    if is_openai_model(model):
        log.info(f"[LLM_FACTORY] Creating OpenAI LLM: {model}")
        return ChatOpenAI(
            model=model,
            api_key=OPENAI_API_KEY,
            temperature=temperature,
            streaming=streaming,
            stream_usage=True,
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

    elif is_minimax_model(model):
        log.info(f"[LLM_FACTORY] Creating MiniMax LLM: {model}")
        return ChatOpenAI(
            model=model,
            api_key=MINIMAX_API_KEY,
            base_url=MINIMAX_BASE_URL,
            temperature=temperature,
            streaming=streaming,
            stream_usage=True,
        )

    elif is_nebius_model(model):
        # Resolve aliases (e.g. mindstate-ai/education → Qwen/Qwen3-235B)
        real_model = MINDSTATE_ALIASES.get(model, model)
        overrides = NEBIUS_MODEL_OVERRIDES.get(model, {})
        effective_temp = overrides.get("temperature", temperature)
        max_tokens = overrides.get("max_tokens", None)
        req_timeout = overrides.get("request_timeout", 120)
        log.info(f"[LLM_FACTORY] Creating Nebius LLM: {model} → {real_model} (temp={effective_temp}, max_tokens={max_tokens}, timeout={req_timeout})")
        kwargs: dict = dict(
            model=real_model,
            api_key=NEBIUS_API_KEY,
            base_url=NEBIUS_BASE_URL,
            temperature=effective_temp,
            streaming=streaming,
            stream_usage=True,
            request_timeout=req_timeout,
        )
        if max_tokens:
            kwargs["max_tokens"] = max_tokens
        return ChatOpenAI(**kwargs)

    else:
        # Default to OpenAI for unknown prefixes (backward compatibility)
        log.info(f"[LLM_FACTORY] Unknown model prefix, defaulting to OpenAI: {model}")
        return ChatOpenAI(
            model=model,
            api_key=OPENAI_API_KEY,
            temperature=temperature,
            streaming=streaming,
            stream_usage=True,
        )
