# ai/src/generic_agents/services/nebius_image_service.py
"""
Image generation service — backed by OpenAI gpt-image-1 (the same model
ChatGPT uses). The original Nebius Token Factory account does not expose
any image-generation models, so we fall back to OpenAI here while
keeping the rest of the chat stack on Nebius for LLM inference.

The file name is kept (`nebius_image_service`) only to avoid a churn-y
import rename across the codebase. Internally the service no longer
touches Nebius.
"""
import base64
import os
import re
import uuid
from typing import Optional

import requests

from ..utils.logger import log


OPENAI_API_KEY = (
    os.getenv("OPENAI_IMAGE_API_KEY")
    or os.getenv("OPENAI_API_KEY_GENERIC_AGENT")
    or os.getenv("OPENAI_API_KEY")
)
OPENAI_IMAGE_BASE_URL = os.getenv("OPENAI_IMAGE_BASE_URL", "https://api.openai.com/v1")

DEFAULT_IMAGE_MODEL = os.getenv("IMAGE_MODEL", "gpt-image-1")

GENERATED_IMAGES_DIR = os.environ.get("GENERATED_IMAGES_DIR", "/tmp/generated_images")
os.makedirs(GENERATED_IMAGES_DIR, exist_ok=True)


# gpt-image-1 supports a fixed set of sizes — anything else is rejected.
_SIZE_PRESETS = {
    "square": "1024x1024",
    "portrait": "1024x1536",
    "tall": "1024x1536",
    "landscape": "1536x1024",
    "wide": "1536x1024",
    "auto": "auto",
}

_ALLOWED_SIZES = {"1024x1024", "1024x1536", "1536x1024", "auto"}


def _resolve_size(size: Optional[str]) -> str:
    if not size:
        return "1024x1024"
    s = size.strip().lower()
    if s in _SIZE_PRESETS:
        return _SIZE_PRESETS[s]
    if s in _ALLOWED_SIZES:
        return s
    return "1024x1024"


def _resolve_quality(quality: Optional[str]) -> str:
    if not quality:
        return "high"
    q = quality.strip().lower()
    # gpt-image-1 expects: low | medium | high | auto
    mapping = {
        "hd": "high",
        "high": "high",
        "standard": "medium",
        "medium": "medium",
        "low": "low",
        "auto": "auto",
    }
    return mapping.get(q, "high")


def _safe_slug(text: str, length: int = 40) -> str:
    slug = re.sub(r"[^\w\s-]", "", text or "image").strip().replace(" ", "_")
    return slug[:length] or "image"


def generate_image(
    prompt: str,
    size: Optional[str] = None,
    quality: Optional[str] = "hd",
    model: Optional[str] = None,
) -> dict:
    """
    Generate an image via OpenAI gpt-image-1 and store it locally.

    Returns:
        {
          "filename": str,
          "url": "/ai/images/<filename>",
          "model": str,
          "size": "WxH",
        }

    Raises RuntimeError on failure (caller turns this into a user-facing
    error message).
    """
    if not OPENAI_API_KEY:
        raise RuntimeError("OPENAI_API_KEY not configured for image generation")

    if not prompt or not prompt.strip():
        raise RuntimeError("Empty prompt — cannot generate image")

    image_model = model or DEFAULT_IMAGE_MODEL
    resolved_size = _resolve_size(size)
    resolved_quality = _resolve_quality(quality)

    payload: dict = {
        "model": image_model,
        "prompt": prompt.strip(),
        "n": 1,
        "size": resolved_size,
        "quality": resolved_quality,
    }

    log.info(
        f"[OPENAI_IMAGE] Generating image — base={OPENAI_IMAGE_BASE_URL} "
        f"model={image_model} size={resolved_size} quality={resolved_quality} "
        f"prompt={prompt[:80]!r}"
    )

    try:
        response = requests.post(
            f"{OPENAI_IMAGE_BASE_URL.rstrip('/')}/images/generations",
            headers={
                "Authorization": f"Bearer {OPENAI_API_KEY}",
                "Content-Type": "application/json",
            },
            json=payload,
            timeout=180,
        )
    except requests.RequestException as e:
        log.error(f"[OPENAI_IMAGE] Network error: {e}")
        raise RuntimeError(f"OpenAI image API unreachable: {e}")

    if response.status_code != 200:
        body = response.text[:500]
        log.error(f"[OPENAI_IMAGE] HTTP {response.status_code}: {body}")
        raise RuntimeError(f"OpenAI image API returned {response.status_code}: {body}")

    data = response.json()
    items = data.get("data") or []
    if not items:
        raise RuntimeError("OpenAI image API returned no data")

    first = items[0]
    b64 = first.get("b64_json")
    if not b64:
        url = first.get("url")
        if not url:
            raise RuntimeError("OpenAI image API response missing b64_json/url")
        try:
            img_bytes = requests.get(url, timeout=60).content
        except requests.RequestException as e:
            raise RuntimeError(f"Failed to fetch image URL: {e}")
    else:
        try:
            img_bytes = base64.b64decode(b64)
        except Exception as e:
            raise RuntimeError(f"Invalid base64 from OpenAI: {e}")

    file_id = uuid.uuid4().hex[:12]
    filename = f"{_safe_slug(prompt)}_{file_id}.png"
    filepath = os.path.join(GENERATED_IMAGES_DIR, filename)

    with open(filepath, "wb") as fp:
        fp.write(img_bytes)

    log.info(f"[OPENAI_IMAGE] Saved {filepath} ({len(img_bytes)} bytes)")

    return {
        "filename": filename,
        "url": f"/ai/images/{filename}",
        "model": image_model,
        "size": resolved_size,
    }
