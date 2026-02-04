# ai/src/platform_core/services/title_service.py
import os
from openai import OpenAI

from ai.src.platform_core.utils.logger import log

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY_TITLE_GENERATOR"))

TITLE_MODEL = "gpt-4o-mini"


def generate_conversation_title(user_message: str, max_words: int = 7) -> str:
    if not user_message or not user_message.strip():
        return "New Conversation"

    try:
        response = client.chat.completions.create(
            model=TITLE_MODEL,
            messages=[
                {
                    "role": "system",
                    "content": (
                        f"You are a professional editor. Create a concise, title-case summary "
                        f"(max {max_words} words) of the user's message. "
                        "Output ONLY the title text. No quotes, no preamble, no periods."
                    )
                },
                {"role": "user", "content": user_message[:500]}
            ],
            temperature=0.6,
            top_p=0.9,  # Ensures variety while keeping quality
            presence_penalty=0.1,  # Slight nudge to avoid repetitive phrasing
            max_tokens=25  # Titles should never be long anyway
        )

        title = response.choices[0].message.content.strip().strip('"\'')
        log.info(f"[TITLE_SERVICE] Generated title: {title}")
        return title[:80]

    except Exception as e:
        log.warning(f"[TITLE_SERVICE] LLM failed: {e}")
        # Clean fallback: use message but strip common fillers
        clean_fallback = user_message[:50].strip()
        return clean_fallback if clean_fallback else "New Conversation"