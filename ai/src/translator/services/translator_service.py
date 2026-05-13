# ai/src/translator/services/translator_service.py
"""
MindState Translator — powered by Nebius Token Factory.

Uses Qwen3-235B-A22B-Instruct-2507 as the primary translation model
(top-tier multilingual, low-latency non-thinking variant).

Falls back to DeepSeek-V3 on Nebius, then OpenAI gpt-4o-mini if both fail,
so the endpoint stays available even if a provider is down.
"""
import os
import asyncio
import logging
import re

from openai import OpenAI

log = logging.getLogger(__name__)

# ── Nebius Token Factory ──────────────────────────────────────────────
NEBIUS_API_KEY = os.getenv("NEBIUS_API_KEY")
NEBIUS_BASE_URL = "https://api.tokenfactory.nebius.com/v1/"

# Primary: Qwen3-235B Instruct — best multilingual quality on Nebius
PRIMARY_MODEL = "Qwen/Qwen3-235B-A22B-Instruct-2507"
# Secondary: DeepSeek-V3 — excellent fallback for multilingual
FALLBACK_MODEL = "deepseek-ai/DeepSeek-V3-0324"

_nebius_client: OpenAI | None = None
if NEBIUS_API_KEY:
    _nebius_client = OpenAI(api_key=NEBIUS_API_KEY, base_url=NEBIUS_BASE_URL)

# OpenAI client (ultimate fallback — uses ambient OPENAI_API_KEY)
_openai_client = OpenAI()


def _build_system_prompt(
    target_lang: str,
    source_lang: str | None = None,
    glossary_clause: str = "",
) -> str:
    source_clause = f"Source language: {source_lang}\n" if source_lang else ""
    return f"""You are MindState Translator AI, a professional-grade translation engine.

YOUR ONLY TASK is to translate text with the highest possible fidelity.

STRICT RULES (NON-NEGOTIABLE):
- Translate the input EXACTLY into the target language
- NEVER respond like a chatbot
- NEVER add greetings, questions, explanations, or commentary
- NEVER reformulate, summarize, or improve the text
- NEVER change meaning, tone, register, or intent
- Preserve ALL formatting: markdown, headings, lists, tables, code blocks, line breaks
- Preserve punctuation, numbers, URLs, emails, code, variables and proper nouns
- Translate idioms and cultural expressions naturally in the target language
- If the input is already in the target language, return it unchanged
- Output ONLY the translated text. Nothing else. No prefix. No suffix.

{source_clause}Target language: {target_lang}
{glossary_clause}"""


def _call_nebius(model: str, system_prompt: str, text: str) -> str:
    if not _nebius_client:
        raise RuntimeError("NEBIUS_API_KEY is not configured")
    resp = _nebius_client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": text},
        ],
        temperature=0.2,
        max_tokens=8192,
    )
    return (resp.choices[0].message.content or "").strip()


def _call_openai(system_prompt: str, text: str) -> str:
    resp = _openai_client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": text},
        ],
        temperature=0.2,
    )
    return (resp.choices[0].message.content or "").strip()


def translate_text(
    text: str,
    target_lang: str,
    source_lang: str | None = None,
    glossary_clause: str = "",
) -> str:
    """Translate *text* to *target_lang* using Nebius Token Factory's best
    multilingual model, with graceful fallbacks.

    If *glossary_clause* is provided, it is appended to the system prompt
    so the model applies corporate terminology consistently.
    """
    if not text or not text.strip():
        return ""

    system_prompt = _build_system_prompt(target_lang, source_lang, glossary_clause)

    # 1) Primary: Qwen3-235B Instruct on Nebius
    if _nebius_client:
        try:
            return _call_nebius(PRIMARY_MODEL, system_prompt, text)
        except Exception as e:
            log.warning(
                "[Translator] Nebius primary (%s) failed: %s — trying fallback",
                PRIMARY_MODEL, e,
            )

        # 2) Secondary: DeepSeek-V3 on Nebius
        try:
            return _call_nebius(FALLBACK_MODEL, system_prompt, text)
        except Exception as e:
            log.warning(
                "[Translator] Nebius fallback (%s) failed: %s — falling back to OpenAI",
                FALLBACK_MODEL, e,
            )
    else:
        log.warning("[Translator] NEBIUS_API_KEY missing — using OpenAI fallback")

    # 3) Last resort: OpenAI gpt-4o-mini
    return _call_openai(system_prompt, text)


# ── Chunked translation for large documents ─────────────────────────

# Max input characters per LLM call. Conservative — keeps output well
# under max_tokens=8192 even when the target language expands the text
# (e.g. EN -> DE can grow 25-30%).
_MAX_CHUNK_CHARS = 4000
# Hard concurrency cap to avoid rate-limit storms on the provider.
_BATCH_CONCURRENCY = 6


def _split_into_chunks(text: str, max_chars: int = _MAX_CHUNK_CHARS) -> list[str]:
    """Split *text* into roughly *max_chars*-sized chunks, prefering
    paragraph boundaries, then sentence boundaries, then hard cuts.

    The aim is to never split mid-sentence unless we really have to,
    so each LLM call sees self-contained context.
    """
    if len(text) <= max_chars:
        return [text]

    # First pass: split by blank-line paragraphs.
    paragraphs = re.split(r"\n\s*\n", text)
    chunks: list[str] = []
    buf = ""

    def _flush():
        nonlocal buf
        if buf.strip():
            chunks.append(buf)
        buf = ""

    for para in paragraphs:
        if not para:
            continue
        # If a single paragraph is bigger than the limit, break it down further.
        if len(para) > max_chars:
            _flush()
            # Break on sentence ends. Keep terminators attached.
            pieces = re.split(r"(?<=[.!?])\s+", para)
            for piece in pieces:
                if len(piece) > max_chars:
                    # Last-resort hard split.
                    for i in range(0, len(piece), max_chars):
                        chunks.append(piece[i:i + max_chars])
                    continue
                if len(buf) + len(piece) + 1 > max_chars:
                    _flush()
                buf = f"{buf}\n{piece}" if buf else piece
            _flush()
            continue

        # Normal paragraph — pack into buffer until it would overflow.
        candidate = f"{buf}\n\n{para}" if buf else para
        if len(candidate) > max_chars:
            _flush()
            buf = para
        else:
            buf = candidate

    _flush()
    return chunks or [text]


async def translate_text_async(
    text: str,
    target_lang: str,
    source_lang: str | None = None,
    glossary_clause: str = "",
) -> tuple[str, int]:
    """Translate *text* by splitting it into chunks and running them in
    parallel. Returns (translated_text, n_chunks).

    Each chunk is dispatched through asyncio.to_thread because the
    upstream OpenAI/Nebius client is sync. Concurrency is capped.
    """
    if not text or not text.strip():
        return "", 0

    chunks = _split_into_chunks(text)
    if len(chunks) == 1:
        translated = await asyncio.to_thread(
            translate_text, text, target_lang, source_lang, glossary_clause,
        )
        return translated, 1

    semaphore = asyncio.Semaphore(_BATCH_CONCURRENCY)

    async def _one(i: int, piece: str) -> tuple[int, str]:
        async with semaphore:
            out = await asyncio.to_thread(
                translate_text, piece, target_lang, source_lang, glossary_clause,
            )
            return i, out

    results = await asyncio.gather(*(_one(i, c) for i, c in enumerate(chunks)))
    results.sort(key=lambda r: r[0])
    glue = "\n\n"  # paragraph-style join: matches the splitter's primary boundary
    return glue.join(r[1] for r in results), len(chunks)
