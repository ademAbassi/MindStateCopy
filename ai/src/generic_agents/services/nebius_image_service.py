# ai/src/generic_agents/services/nebius_image_service.py
"""
Nebius Token Factory image generation service.

Calls the OpenAI-compatible /v1/images/generations endpoint exposed by
Nebius and persists the result on local disk so the SPA can render it
through the /ai/images/{filename} route.

Default model: black-forest-labs/flux-dev (closest to DALL-E 3 / Claude
quality among Nebius offerings; flux-schnell is faster but lower
fidelity).
"""
import base64
import os
import re
import uuid
from typing import Literal, Optional

import requests

from ..utils.logger import log


NEBIUS_API_KEY = os.getenv("NEBIUS_IMAGE_API_KEY") or os.getenv("NEBIUS_API_KEY")
# Image generation lives on Nebius AI Studio, not Token Factory (which is
# LLM-only). Allow override via NEBIUS_IMAGE_BASE_URL.
NEBIUS_IMAGE_BASE_URL = os.getenv(
    "NEBIUS_IMAGE_BASE_URL",
    "https://api.studio.nebius.ai/v1",
)

DEFAULT_IMAGE_MODEL = os.getenv("NEBIUS_IMAGE_MODEL", "black-forest-labs/flux-schnell")

GENERATED_IMAGES_DIR = os.environ.get("GENERATED_IMAGES_DIR", "/tmp/generated_images")
os.makedirs(GENERATED_IMAGES_DIR, exist_ok=True)


_SIZE_PRESETS = {
    "square": "1024x1024",
    "portrait": "832x1216",
    "landscape": "1216x832",
    "wide": "1344x768",
    "tall": "768x1344",
}


def _resolve_size(size: Optional[str]) -> str:
    if not size:
        return "1024x1024"
    s = size.strip().lower()
    if s in _SIZE_PRESETS:
        return _SIZE_PRESETS[s]
    if re.fullmatch(r"\d{3,4}x\d{3,4}", s):
        return s
    return "1024x1024"


def _safe_slug(text: str, length: int = 40) -> str:
    slug = re.sub(r"[^\w\s-]", "", text or "image").strip().replace(" ", "_")
    return slug[:length] or "image"


def generate_image(
    prompt: str,
    size: Optional[str] = None,
    quality: Literal["standard", "hd"] = "hd",
    model: Optional[str] = None,
) -> dict:
    """
    Generate an image via Nebius Token Factory and store it locally.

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
    if not NEBIUS_API_KEY:
        raise RuntimeError("NEBIUS_API_KEY not configured")

    if not prompt or not prompt.strip():
        raise RuntimeError("Empty prompt — cannot generate image")

    image_model = model or DEFAULT_IMAGE_MODEL
    resolved_size = _resolve_size(size)
    # flux-dev is HQ but slower; schnell auto-uses 4 steps
    num_inference_steps = 4 if "schnell" in image_model else (
        30 if quality == "hd" else 20
    )

    payload = {
        "model": image_model,
        "prompt": prompt.strip(),
        "response_format": "b64_json",
        "n": 1,
        "size": resolved_size,
        "num_inference_steps": num_inference_steps,
    }

    log.info(
        f"[NEBIUS_IMAGE] Generating image — base={NEBIUS_IMAGE_BASE_URL} "
        f"model={image_model} size={resolved_size} "
        f"steps={num_inference_steps} prompt={prompt[:80]!r}"
    )

    try:
        response = requests.post(
            f"{NEBIUS_IMAGE_BASE_URL.rstrip('/')}/images/generations",
            headers={
                "Authorization": f"Bearer {NEBIUS_API_KEY}",
                "Content-Type": "application/json",
            },
            json=payload,
            timeout=180,
        )
    except requests.RequestException as e:
        log.error(f"[NEBIUS_IMAGE] Network error: {e}")
        raise RuntimeError(f"Nebius image API unreachable: {e}")

    if response.status_code != 200:
        body = response.text[:500]
        log.error(f"[NEBIUS_IMAGE] HTTP {response.status_code}: {body}")
        raise RuntimeError(f"Nebius image API returned {response.status_code}")

    data = response.json()
    items = data.get("data") or []
    if not items:
        raise RuntimeError("Nebius image API returned no data")

    first = items[0]
    b64 = first.get("b64_json")
    if not b64:
        # Fallback if provider switched to URL-style response
        url = first.get("url")
        if not url:
            raise RuntimeError("Nebius image API response missing b64_json/url")
        try:
            img_bytes = requests.get(url, timeout=60).content
        except requests.RequestException as e:
            raise RuntimeError(f"Failed to fetch image URL: {e}")
    else:
        try:
            img_bytes = base64.b64decode(b64)
        except Exception as e:
            raise RuntimeError(f"Invalid base64 from Nebius: {e}")

    file_id = uuid.uuid4().hex[:12]
    filename = f"{_safe_slug(prompt)}_{file_id}.png"
    filepath = os.path.join(GENERATED_IMAGES_DIR, filename)

    with open(filepath, "wb") as fp:
        fp.write(img_bytes)

    log.info(
        f"[NEBIUS_IMAGE] Saved {filepath} ({len(img_bytes)} bytes)"
    )

    return {
        "filename": filename,
        "url": f"/ai/images/{filename}",
        "model": image_model,
        "size": resolved_size,
    }
