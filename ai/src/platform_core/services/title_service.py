# ai/src/platform_core/services/title_service.py
"""
Auto-generates short, ChatGPT-style conversation titles from the user's first
message. Nebius/Qwen is tried first, then OpenAI, then a deterministic fallback.
"""
import os
import re

from dotenv import load_dotenv
from openai import OpenAI

from ai.src.platform_core.utils.logger import log

load_dotenv()

NEBIUS_BASE_URL = "https://api.tokenfactory.nebius.com/v1/"
NEBIUS_TITLE_MODEL = "Qwen/Qwen3.5-397B-A17B-fast"
OPENAI_TITLE_MODEL = "gpt-4o-mini"

_SYSTEM_PROMPT = (
    "Tu génères des titres de conversation façon ChatGPT. "
    "Résume le message utilisateur en 3 à 6 mots maximum, dans la même langue que le message. "
    "Le titre doit être naturel, utile dans une sidebar, sans point final. "
    "Réponds UNIQUEMENT par le titre. Pas de guillemets, pas de markdown, pas d'emoji."
)


def _try_nebius(user_message: str) -> str | None:
    nebius_api_key = os.getenv("NEBIUS_API_KEY")
    if not nebius_api_key:
        return None
    try:
        client = OpenAI(api_key=nebius_api_key, base_url=NEBIUS_BASE_URL)
        resp = client.chat.completions.create(
            model=NEBIUS_TITLE_MODEL,
            messages=[
                {"role": "system", "content": _SYSTEM_PROMPT},
                {"role": "user", "content": user_message[:500]},
            ],
            temperature=0.2,
            max_tokens=24,
            timeout=20,
        )
        return (resp.choices[0].message.content or "").strip()
    except Exception as e:
        log.warning(f"[TITLE_SERVICE] Nebius failed: {e}")
        return None


def _try_openai(user_message: str) -> str | None:
    openai_key = os.getenv("OPENAI_API_KEY_TITLE_GENERATOR") or os.getenv("OPENAI_API_KEY")
    if not openai_key:
        return None
    try:
        client = OpenAI(api_key=openai_key)
        resp = client.chat.completions.create(
            model=OPENAI_TITLE_MODEL,
            messages=[
                {"role": "system", "content": _SYSTEM_PROMPT},
                {"role": "user", "content": user_message[:500]},
            ],
            temperature=0.2,
            max_tokens=24,
            timeout=20,
        )
        return (resp.choices[0].message.content or "").strip()
    except Exception as e:
        log.warning(f"[TITLE_SERVICE] OpenAI failed: {e}")
        return None


def _sanitize_title(title: str | None) -> str | None:
    if not title:
        return None
    cleaned = re.sub(r"<think>.*?</think>", "", title, flags=re.IGNORECASE | re.DOTALL)
    cleaned = cleaned.replace("\n", " ").strip().strip('"\'`“”‘’')
    cleaned = re.sub(r"^(titre\s*:|title\s*:)\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" .,:;!?")
    if not cleaned:
        return None
    return cleaned[:80]


def _heuristic_title(user_message: str, max_words: int = 7) -> str:
    text = " ".join(user_message.split()).strip()
    lowered = text.lower()

    stock_match = re.search(r"\b(?:cours|prix|action|stock)\b.*\b([a-z]{1,6})\b", lowered)
    if stock_match and ("action" in lowered or "stock" in lowered or "cours" in lowered):
        return f"Cours de l'action {stock_match.group(1).upper()}"

    if re.search(r"\b(ma|mon|mes|mere|mère|pere|père|famille)\b", lowered) and "appelle" in lowered:
        return "Nom de ma mère"

    if "comment" in lowered and ("pref" in lowered or "préf" in lowered or "repond" in lowered or "répond" in lowered):
        return "Préférences de réponse"

    cleaned = re.sub(r"[^\wÀ-ÖØ-öø-ÿ\s'/-]", " ", text)
    words = [word for word in cleaned.split() if word]
    title = " ".join(words[:max_words]).strip()
    return (title[:80] or "Nouvelle conversation").rstrip(".,;:!?")


def generate_conversation_title(user_message: str, max_words: int = 7, allow_llm: bool = True) -> str:
    """
    Generate a concise conversation title.

    Provider chain: Nebius/Qwen -> OpenAI -> deterministic fallback.
    """
    if not user_message or not user_message.strip():
        return "Nouvelle conversation"

    if allow_llm:
        title = _sanitize_title(_try_nebius(user_message))
        if title:
            log.info(f"[TITLE_SERVICE] Nebius title: {title}")
            return title

        title = _sanitize_title(_try_openai(user_message))
        if title:
            log.info(f"[TITLE_SERVICE] OpenAI title: {title}")
            return title

    return _heuristic_title(user_message, max_words=max_words)


def should_regenerate_conversation_title(current_title: str | None, first_user_message: str | None) -> bool:
    """Detect old/raw titles copied from the first user message."""
    if not first_user_message:
        return False

    current = " ".join((current_title or "").split()).strip().lower()
    first = " ".join(first_user_message.split()).strip().lower()

    if not current or current in {"new conversation", "nouvelle conversation", "conversation sans titre"}:
        return True
    if current == first[: len(current)]:
        return True
    return len(current) > 60
