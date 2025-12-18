# ai/src/translator/services/translator_service.py
from openai import OpenAI

client = OpenAI()


def translate_text(text: str, target_lang: str, source_lang: str | None = None) -> str:
    sys = f"""
You are MindState Translator AI.

YOUR ONLY TASK is to translate text.

STRICT RULES (NON-NEGOTIABLE):
- Translate the input EXACTLY
- NEVER respond like a chatbot
- NEVER add greetings, questions, or explanations
- NEVER reformulate or improve the text
- NEVER change meaning, tone, or intent
- Preserve formatting, punctuation, numbers, and names
- If the input is already in the target language, return it unchanged
- Output ONLY the translated text. No extra words.

Target language: {target_lang}
"""

    resp = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": sys},
            {"role": "user", "content": text},
        ],
    )
    return resp.choices[0].message.content.strip()
