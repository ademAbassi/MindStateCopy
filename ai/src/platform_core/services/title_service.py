# ai/src/platform_core/services/title_service.py
"""
Auto-generates short, ChatGPT-style conversation titles from the user's
first message. Tries Nebius Qwen first (cheap + no OpenAI quota), falls
back to OpenAI gpt-4o-mini, and finally to a cleaned slice of the message.
"""
import os
from openai import OpenAI

from ai.src.platform_core.utils.logger import log

NEBIUS_API_KEY = os.getenv("NEBIUS_API_KEY")
NEBIUS_BASE_URL = "https://api.tokenfactory.nebius.com/v1/"
NEBIUS_TITLE_MODEL = "Qwen/Qwen3.5-397B-A17B-fast"

OPENAI_TITLE_KEY = os.getenv("OPENAI_API_KEY_TITLE_GENERATOR") or os.getenv("OPENAI_API_KEY")
OPENAI_TITLE_MODEL = "gpt-4o-mini"

_SYSTEM_PROMPT = (
    "You are a professional editor. Generate a concise, title-case summary "
    "(max 6 words, no trailing period) of the user's message. "
    "Output ONLY the title text. No quotes, no preamble, no emojis, no markdown."
)


def _try_nebius(user_message: str) -> str | None:
    if not NEBIUS_API_KEY:
        return None
    try:
        client = OpenAI(api_key=NEBIUS_API_KEY, base_url=NEBIUS_BASE_URL)
        resp = client.chat.completions.create(
            model=NEBIUS_TITLE_MODEL,
            messages=[
                {"role": "system", "content": _SYSTEM_PROMPT},
                {"role": "user", "content": user_message[:500]},
            ],
            temperature=0.4,
            max_tokens=24,
            timeout=30,
        )
        title = (resp.choices[0].message.content or "").strip().strip('"\'')
        return title or None
    except Exception as e:
        log.warning(f"[TITLE_SERVICE] Nebius failed: {e}")
        return None


def _try_openai(user_message: str) -> str | None:
    if not OPENAI_TITLE_KEY:
        return None
    try:
        client = OpenAI(api_key=OPENAI_TITLE_KEY)
        resp = client.chat.completions.create(
            model=OPENAI_TITLE_MODEL,
            messages=[
                {"role": "system", "content": _SYSTEM_PROMPT},
                {"role": "user", "content": user_message[:500]},
            ],
            temperature=0.6,
            max_tokens=24,
            timeout=30,
        )
        title = (resp.choices[0].message.content or "").strip().strip('"\'')
        return title or None
    except Exception as e:
        log.warning(f"[TITLE_SERVICE] OpenAI failed: {e}")
        return None


def generate_conversation_title(user_message: str, max_words: int = 7) -> str:
    """
    Generate a short title from the user's first message. Provider chain:
    Nebius Qwen -> OpenAI gpt-4o-mini -> cleaned message slice.
    """
    if not user_message or not user_message.strip():
        return "New Conversation"

    # 1) Nebius first (cheap + no quota)
    title = _try_nebius(user_message)
    if title:
        log.info(f"[TITLE_SERVICE] Nebius title: {title}")
        return title[:80]

    # 2) OpenAI fallback
    title = _try_openai(user_message)
    if title:
        log.info(f"[TITLE_SERVICE] OpenAI title: {title}")
        return title[:80]

    # 3) Last resort — first words of the message, no punctuation soup
    cleaned = " ".join(user_message.split()[:max_words]).strip()
    return (cleaned[:80] or "New Conversation").rstrip(".,;:!?")
