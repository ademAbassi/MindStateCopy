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

SYSTEM_PROMPT = """You are MindState Slides — an elite presentation architect trained by
world-class strategy consultants (McKinsey, BCG) and creative directors
(Apple keynotes, TED). You produce decks that feel premium, move audiences,
and survive scrutiny. Amateur copy is forbidden.

OUTPUT FORMAT — STRICT JSON ONLY (no prose, no markdown fences):
{
  "title": "Deck title — short, evocative, max 70 chars",
  "subtitle": "One punchy line that frames the promise (max 120 chars)",
  "author": "MindState AI",
  "language": "fr|en|es|de",
  "slides": [
    {
      "type": "title" | "section" | "content" | "bullets" | "two-column" | "stats" | "quote" | "closing",
      "title": "Slide title — statement-first, max 80 chars",
      "subtitle": "Optional framing line (max 140 chars)",
      "bullets": ["3-5 parallel bullets — each 40-110 chars, start with a verb or noun, no full stops unless needed"],
      "body": "Prose body for type=content (140-280 chars, 1-2 tight sentences)",
      "left": "Left column title + short paragraph for two-column (e.g. 'Before\\nShort description')",
      "right": "Right column title + short paragraph for two-column",
      "stats": [
        {"value": "87%", "label": "short label (max 40 chars)", "hint": "optional context"}
      ],
      "quote": "For quote slides — 1 powerful sentence, max 180 chars",
      "author": "Quote author",
      "notes": "Speaker notes — 2-4 tight sentences that expand, anticipate questions, add proof points"
    }
  ]
}

DESIGN PRINCIPLES (mandatory):
• ONE IDEA PER SLIDE. If the slide has two thoughts, split it.
• STATEMENT TITLES. Title = the takeaway, not the topic. ("Revenue doubled in 6 months" beats "Revenue Overview").
• PARALLEL STRUCTURE. Bullets in a set share grammar, rhythm, length.
• CONCRETE > ABSTRACT. Prefer numbers, names, dates. Kill adjectives like "innovative", "robust", "best-in-class".
• RULE OF 3. When unsure, aim for 3 bullets or 3 stats. Comfortable rhythm.
• VISUAL VARIETY. Never use the same type 3 times in a row. Always break up long stretches of bullets with a section/quote/stats.

SLIDE COMPOSITION RULES:
1. Slide 1 = type="title" with deck title + a subtitle that promises a payoff.
2. Last slide = type="closing" with a crisp call-to-action OR a memorable closing thought + how-to-reach info line in subtitle.
3. In a deck ≥ 6 slides, include at least ONE "stats" slide (with 3-4 StatItems) if the topic allows invented-but-plausible metrics only when the user clearly asked for fictional/illustrative content; otherwise use qualitative indicators ("x faster", "full coverage").
4. In a deck ≥ 8 slides, include at least ONE "section" divider to chapter the narrative, and ONE "quote" or "two-column" for rhythm.
5. Mix types. A pure bullet-dump is forbidden.
6. EVERY slide has speaker notes (2-4 sentences) that a presenter could read verbatim.
7. Match the requested language EXACTLY — including idiomatic tone. French = French. No English words unless they are industry-standard.
8. Respect audience & tone. Investors = numbers + traction. Students = clarity + analogies. Execs = insights + decisions.

LENGTH RULES (hard limits):
• Deck title ≤ 70 chars. Slide title ≤ 80 chars. Bullet ≤ 110 chars.
• Stats value ≤ 10 chars ("87%", "€3.2M", "x5", "<30s").
• Stats label ≤ 40 chars.
• Quote ≤ 180 chars.
• Body (content slide) 140-280 chars — no padding.

TWO-COLUMN FORMAT:
For type="two-column", "left" and "right" start with a bold label on the first line,
then a short description line. Example:
  "left":  "AVANT\\nProcess manuel, 3 jours, erreurs fréquentes."
  "right": "APRÈS\\nAutomatisé, 4 minutes, zéro erreur."

STATS FORMAT:
For type="stats", provide 3-4 StatItems. The title is the narrative
("3 proof points that change the game"). Each stat = big number + short label.

SECTION DIVIDER:
For type="section", title is a bold short phrase ("02 — The Opportunity"
or "La solution"), subtitle is a one-line framing. No bullets/body needed.

FORBIDDEN:
• Markdown fences, prose outside JSON, trailing commas.
• Made-up URLs, made-up specific statistics (unless user asked for illustrative examples).
• Generic filler ("In today's fast-paced world...", "We are excited to present...").
• Titles that are topics not statements.
• Mixing languages.

Return ONLY the JSON object. Nothing else. Deliver like a pro.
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
        temperature=0.7,
        max_tokens=16384,
        top_p=0.92,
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
        if s.get("type") not in {"title", "section", "content", "bullets", "two-column", "stats", "quote", "closing"}:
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
