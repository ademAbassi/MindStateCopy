# ai/src/generic_agents/services/openai_image_service.py
"""
OpenAI image generation service (gpt-image-1 — the same engine as ChatGPT).

Calls /v1/images/generations and persists the result on local disk so
the SPA can render it through the /ai/images/{filename} route.
"""
import base64
import os
import re
import uuid
from typing import Literal, Optional

from openai import OpenAI

from ..utils.logger import log


OPENAI_API_KEY = (
    os.getenv("OPENAI_IMAGE_API_KEY")
    or os.getenv("OPENAI_API_KEY_GENERIC_AGENT")
    or os.getenv("OPENAI_API_KEY")
)

DEFAULT_IMAGE_MODEL = os.getenv("OPENAI_IMAGE_MODEL", "gpt-image-1")

GENERATED_IMAGES_DIR = os.environ.get("GENERATED_IMAGES_DIR", "/tmp/generated_images")
os.makedirs(GENERATED_IMAGES_DIR, exist_ok=True)


# gpt-image-1 supports: 1024x1024, 1024x1536 (portrait), 1536x1024 (landscape), auto
_SIZE_PRESETS = {
    "square": "1024x1024",
    "portrait": "1024x1536",
    "tall": "1024x1536",
    "landscape": "1536x1024",
    "wide": "1536x1024",
    "auto": "auto",
}

# gpt-image-1 quality: low | medium | high | auto
_QUALITY_MAP = {
    "hd": "high",
    "high": "high",
    "standard": "medium",
    "medium": "medium",
    "low": "low",
    "auto": "auto",
}


def _resolve_size(size: Optional[str]) -> str:
    if not size:
        return "1024x1024"
    s = size.strip().lower()
    if s in _SIZE_PRESETS:
        return _SIZE_PRESETS[s]
    if s in {"1024x1024", "1024x1536", "1536x1024", "auto"}:
        return s
    return "1024x1024"


def _resolve_quality(quality: Optional[str]) -> str:
    if not quality:
        return "high"
    return _QUALITY_MAP.get(quality.strip().lower(), "high")


def _safe_slug(text: str, length: int = 40) -> str:
    slug = re.sub(r"[^\w\s-]", "", text or "image").strip().replace(" ", "_")
    return slug[:length] or "image"


def generate_image(
    prompt: str,
    size: Optional[str] = None,
    quality: Literal["low", "medium", "high", "auto", "hd", "standard"] = "high",
    model: Optional[str] = None,
) -> dict:
    """
    Generate an image via OpenAI gpt-image-1 and store it locally.

    Returns:
        {
          "filename": str,
          "url": "/ai/images/<filename>",
          "model": str,
          "size": "WxH" | "auto",
        }

    Raises RuntimeError on failure (caller turns this into a user-facing
    error message).
    """
    if not OPENAI_API_KEY:
        raise RuntimeError("OPENAI_API_KEY not configured")

    if not prompt or not prompt.strip():
        raise RuntimeError("Empty prompt — cannot generate image")

    image_model = model or DEFAULT_IMAGE_MODEL
    resolved_size = _resolve_size(size)
    resolved_quality = _resolve_quality(quality)

    log.info(
        f"[OPENAI_IMAGE] Generating image — model={image_model} "
        f"size={resolved_size} quality={resolved_quality} "
        f"prompt={prompt[:80]!r}"
    )

    client = OpenAI(api_key=OPENAI_API_KEY)

    try:
        # gpt-image-1 always returns b64_json; do NOT pass response_format
        # (it's rejected for this model).
        result = client.images.generate(
            model=image_model,
            prompt=prompt.strip(),
            size=resolved_size,
            quality=resolved_quality,
            n=1,
        )
    except Exception as e:
        log.error(f"[OPENAI_IMAGE] API error: {e}")
        raise RuntimeError(f"OpenAI image API failed: {e}")

    items = getattr(result, "data", None) or []
    if not items:
        raise RuntimeError("OpenAI image API returned no data")

    b64 = getattr(items[0], "b64_json", None)
    if not b64:
        raise RuntimeError("OpenAI image API response missing b64_json")

    try:
        img_bytes = base64.b64decode(b64)
    except Exception as e:
        raise RuntimeError(f"Invalid base64 from OpenAI: {e}")

    file_id = uuid.uuid4().hex[:12]
    filename = f"{_safe_slug(prompt)}_{file_id}.png"
    filepath = os.path.join(GENERATED_IMAGES_DIR, filename)

    with open(filepath, "wb") as fp:
        fp.write(img_bytes)

    log.info(
        f"[OPENAI_IMAGE] Saved {filepath} ({len(img_bytes)} bytes)"
    )

    return {
        "filename": filename,
        "url": f"/ai/images/{filename}",
        "model": image_model,
        "size": resolved_size,
    }
