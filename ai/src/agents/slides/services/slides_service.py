# ai/src/agents/slides/services/slides_service.py
"""
Slides generation service — powered by MindState AI Nova (Qwen/Qwen3.5-397B-A17B-fast)
via Nebius Token Factory. Nova is a flagship fast MoE (397B total / 17B active) that
excels at structured creative output with low latency — ideal for interactive slide
generation.
"""
import json
import os
import re
from typing import Optional

from openai import OpenAI
from dotenv import load_dotenv

from ..api.schemas.slides import (
    GenerateSlidesRequest,
    GenerateSlidesResponse,
    SlideDeck,
    SlideIn,
)
from ...insight_agent.agent.llm_client import NEBIUS_BASE_URL  # re-use constant
from ....utils.logger import log

load_dotenv()

NEBIUS_API_KEY = os.getenv("NEBIUS_API_KEY")
NOVA_MODEL = "Qwen/Qwen3.5-397B-A17B-fast"
FALLBACK_MODEL = "Qwen/Qwen3-235B-A22B-Thinking-2507"   # Apex — used if Nova fails

_client = OpenAI(api_key=NEBIUS_API_KEY, base_url=NEBIUS_BASE_URL)


# ──────────────────────────────────────────────────────────────────────
# Prompting
# ──────────────────────────────────────────────────────────────────────

SYSTEM_PROMPT = """You are MindState Slides, a professional presentation architect.

Your mission: transform a user's topic into a crisp, well-structured slide deck.

OUTPUT FORMAT — STRICT JSON ONLY (no prose, no markdown fences):
{
  "title": "Deck title (short, punchy, max 70 chars)",
  "subtitle": "Optional one-line subtitle",
  "author": "MindState AI",
  "language": "fr|en|es|de",
  "slides": [
    {
      "type": "title" | "content" | "bullets" | "two-column" | "quote" | "closing",
      "title": "Slide title (max 90 chars)",
      "subtitle": "Optional subtitle",
      "bullets": ["3 to 5 concise bullets, each under 120 chars"],
      "body": "Prose body when type=content (120-300 chars)",
      "left": "Left column text for two-column slides",
      "right": "Right column text for two-column slides",
      "quote": "For quote slides",
      "author": "Quote author",
      "notes": "Speaker notes (1-3 sentences)"
    }
  ]
}

SLIDE STRUCTURE RULES:
1. FIRST slide MUST be type="title" with an engaging title + subtitle.
2. LAST slide MUST be type="closing" with a call-to-action or thank-you.
3. IN BETWEEN: mix types for variety — prefer bullets for scannable content,
   two-column for comparisons, quote for impact, content for narrative.
4. Every slide MUST have speaker notes.
5. Keep copy tight. No filler. No jargon. Punchy, specific, concrete.
6. Match the requested language exactly.
7. Respect the tone (professional, inspiring, data-driven, etc.).

DO NOT:
- Output explanations outside the JSON.
- Use markdown code fences.
- Add trailing commas.
- Invent URLs or statistics unless user provides them.

Return ONLY the JSON object.
"""


def _build_user_prompt(req: GenerateSlidesRequest) -> str:
    parts = [
        f"Topic / brief:\n{req.prompt}",
        f"Target number of slides: {req.slide_count}",
        f"Language: {req.language}",
    ]
    if req.audience:
        parts.append(f"Audience: {req.audience}")
    if req.tone:
        parts.append(f"Tone: {req.tone}")
    parts.append("Return ONLY the JSON described in your instructions.")
    return "\n".join(parts)


# ──────────────────────────────────────────────────────────────────────
# JSON extraction helpers
# ──────────────────────────────────────────────────────────────────────

_FENCE_RE = re.compile(r"^\s*```(?:json)?\s*|\s*```\s*$", re.MULTILINE)


def _extract_json(raw: str) -> Optional[dict]:
    """Robustly extract the first JSON object from the model output."""
    if not raw:
        return None
    cleaned = _FENCE_RE.sub("", raw).strip()

    # Fast path
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass

    # Fallback: find the first balanced { ... } block
    start = cleaned.find("{")
    if start == -1:
        return None
    depth = 0
    for i in range(start, len(cleaned)):
        ch = cleaned[i]
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                try:
                    return json.loads(cleaned[start : i + 1])
                except json.JSONDecodeError:
                    return None
    return None


# ──────────────────────────────────────────────────────────────────────
# LLM call
# ──────────────────────────────────────────────────────────────────────

def _call_model(model: str, req: GenerateSlidesRequest) -> str:
    log.info(f"[SLIDES] Generating deck with {model} (slides={req.slide_count}, lang={req.language})")
    resp = _client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": _build_user_prompt(req)},
        ],
        temperature=0.55,
        max_tokens=12288,
        timeout=180,
        response_format={"type": "json_object"},
    )
    return (resp.choices[0].message.content or "").strip()


def generate_deck(req: GenerateSlidesRequest) -> GenerateSlidesResponse:
    """Generate a slide deck using Nova, falling back to Apex if Nova errors."""
    raw = ""
    used_model = NOVA_MODEL
    try:
        raw = _call_model(NOVA_MODEL, req)
    except Exception as e:
        log.warning(f"[SLIDES] Nova failed ({e}); falling back to Apex")
        used_model = FALLBACK_MODEL
        raw = _call_model(FALLBACK_MODEL, req)

    data = _extract_json(raw)
    if not data:
        log.error(f"[SLIDES] Model returned unparseable output: {raw[:500]}")
        raise ValueError("LLM returned unparseable JSON")

    # Normalize / safety
    data.setdefault("title", "Untitled deck")
    data.setdefault("language", req.language)
    slides = data.get("slides") or []
    if not isinstance(slides, list) or len(slides) == 0:
        raise ValueError("LLM returned a deck with no slides")

    # Validate via Pydantic (drops unknown fields, enforces types)
    normalized_slides = []
    for s in slides:
        if not isinstance(s, dict):
            continue
        # Coerce unknown types to "content"
        if s.get("type") not in {"title", "content", "bullets", "two-column", "quote", "closing"}:
            s["type"] = "content"
        try:
            normalized_slides.append(SlideIn(**s))
        except Exception as e:   # noqa: BLE001
            log.warning(f"[SLIDES] skipping malformed slide: {e}")

    if not normalized_slides:
        raise ValueError("No valid slides after normalization")

    deck = SlideDeck(
        title=str(data.get("title", "Untitled deck"))[:140],
        subtitle=data.get("subtitle"),
        author=data.get("author") or "MindState AI",
        language=data.get("language", req.language),
        slides=normalized_slides,
    )
    return GenerateSlidesResponse(deck=deck, model=used_model)
