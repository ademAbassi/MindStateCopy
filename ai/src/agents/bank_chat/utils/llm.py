# ai/src/agents/bank_chat/utils/llm.py
import os

from dotenv import load_dotenv

from langchain_core.language_models import BaseChatModel
from langchain_anthropic import ChatAnthropic
from langchain_openai import ChatOpenAI


load_dotenv()

ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY_BANK_CHAT")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_BANK_CHAT")
NEBIUS_API_KEY = os.getenv("NEBIUS_API_KEY")
provider = (os.getenv("LLM_PROVIDER") or "nebius").lower()

# Nebius Token Factory — hosts Qwen & other open-weight models
NEBIUS_BASE_URL = "https://api.tokenfactory.nebius.com/v1/"
NEBIUS_BANK_CHAT_MODEL = "Qwen/Qwen3.5-397B-A17B-fast"  # MindState "Nova" — flagship fast MoE


def get_chat_model(streaming: bool = False) -> BaseChatModel:
    """
    Returns a provider-agnostic chat model.
    Switch provider via LLM_PROVIDER env var: "nebius" (default), "anthropic" or "openai".
    """
    if provider == "nebius":
        return ChatOpenAI(
            model=NEBIUS_BANK_CHAT_MODEL,
            api_key=NEBIUS_API_KEY,
            base_url=NEBIUS_BASE_URL,
            temperature=0.3,
            max_tokens=12288,
            request_timeout=180,
            streaming=streaming,
        )
    elif provider == "anthropic":
        return ChatAnthropic(
            model="claude-sonnet-4-6",
            api_key=ANTHROPIC_API_KEY,
            temperature=0,
            streaming=streaming,
        )
    elif provider == "openai":
        return ChatOpenAI(
            model="gpt-4.1-mini",
            api_key=OPENAI_API_KEY,
            temperature=0,
            streaming=streaming,
        )
    else:
        raise ValueError(
            f"Unsupported LLM_PROVIDER: '{provider}'. Use 'nebius', 'anthropic' or 'openai'."
        )
