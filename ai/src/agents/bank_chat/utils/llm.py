# ai/src/agents/bank_chat/utils/llm.py
import os

from dotenv import load_dotenv

from langchain_core.language_models import BaseChatModel
from langchain_anthropic import ChatAnthropic
from langchain_openai import ChatOpenAI


load_dotenv()

ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY_BANK_CHAT")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_BANK_CHAT")


def get_chat_model(streaming: bool = False) -> BaseChatModel:
    """
    Returns a provider-agnostic chat model.
    Switch provider via LLM_PROVIDER env var: "anthropic" (default) or "openai".
    """
    provider = os.getenv("LLM_PROVIDER", "anthropic").lower()

    if provider == "anthropic":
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
        raise ValueError(f"Unsupported LLM_PROVIDER: '{provider}'. Use 'anthropic' or 'openai'.")
