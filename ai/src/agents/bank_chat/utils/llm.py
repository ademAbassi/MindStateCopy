# ai/src/agents/bank_chat/utils/llm.py
import os

from dotenv import load_dotenv

from langchain_core.language_models import BaseChatModel
from langchain_anthropic import ChatAnthropic
from langchain_openai import ChatOpenAI

from .logger import log


load_dotenv()

ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY_BANK_CHAT")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_BANK_CHAT")
NEBIUS_API_KEY = os.getenv("NEBIUS_API_KEY")
provider = (os.getenv("LLM_PROVIDER") or "openai").lower()

# Nebius Token Factory — hosts Qwen & other open-weight models
NEBIUS_BASE_URL = "https://api.tokenfactory.nebius.com/v1/"
NEBIUS_BANK_CHAT_MODEL = "Qwen/Qwen3.5-397B-A17B-fast"  # MindState "Nova" — flagship fast MoE


def _mask(key: str | None) -> str:
    if not key:
        return "<MISSING>"
    return f"{key[:6]}…{key[-4:]} (len={len(key)})"


# Log once at module import so we can confirm in pod logs which provider is active
log.info(
    f"[BANK_CHAT_LLM] Provider selected at import: '{provider}' | "
    f"OPENAI_KEY={_mask(OPENAI_API_KEY)} "
    f"ANTHROPIC_KEY={_mask(ANTHROPIC_API_KEY)} "
    f"NEBIUS_KEY={_mask(NEBIUS_API_KEY)}"
)


def get_chat_model(streaming: bool = False) -> BaseChatModel:
    """
    Returns a provider-agnostic chat model.
    Switch provider via LLM_PROVIDER env var: "openai" (default), "anthropic" or "nebius".
    If the selected provider's API key is missing, falls back to the first provider
    that has a key available, so the demo path always gets *some* working LLM.
    """
    # Fallback chain if the configured provider has no key
    chain = [provider] + [p for p in ("openai", "anthropic", "nebius") if p != provider]

    last_err: Exception | None = None
    for p in chain:
        try:
            if p == "nebius":
                if not NEBIUS_API_KEY:
                    raise RuntimeError("NEBIUS_API_KEY missing")
                log.info(f"[BANK_CHAT_LLM] Building Nebius model ({NEBIUS_BANK_CHAT_MODEL}), streaming={streaming}")
                return ChatOpenAI(
                    model=NEBIUS_BANK_CHAT_MODEL,
                    api_key=NEBIUS_API_KEY,
                    base_url=NEBIUS_BASE_URL,
                    temperature=0.3,
                    max_tokens=12288,
                    request_timeout=180,
                    streaming=streaming,
                )
            if p == "anthropic":
                if not ANTHROPIC_API_KEY:
                    raise RuntimeError("ANTHROPIC_API_KEY_BANK_CHAT missing")
                log.info(f"[BANK_CHAT_LLM] Building Anthropic model (claude-sonnet-4-6), streaming={streaming}")
                return ChatAnthropic(
                    model="claude-sonnet-4-6",
                    api_key=ANTHROPIC_API_KEY,
                    temperature=0,
                    streaming=streaming,
                )
            if p == "openai":
                if not OPENAI_API_KEY:
                    raise RuntimeError("OPENAI_API_KEY_BANK_CHAT missing")
                log.info(f"[BANK_CHAT_LLM] Building OpenAI model (gpt-4.1-mini), streaming={streaming}")
                return ChatOpenAI(
                    model="gpt-4.1-mini",
                    api_key=OPENAI_API_KEY,
                    temperature=0,
                    streaming=streaming,
                )
            raise ValueError(f"Unsupported LLM provider: '{p}'")
        except Exception as e:
            last_err = e
            log.warning(f"[BANK_CHAT_LLM] Provider '{p}' unavailable: {e} — trying next")

    # If we're here, every provider failed
    raise RuntimeError(
        f"No usable LLM provider. Configured='{provider}'. Last error: {last_err}"
    )
