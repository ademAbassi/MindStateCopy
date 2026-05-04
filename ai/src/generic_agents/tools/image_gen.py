# ai/src/generic_agents/tools/image_gen.py
"""
LangChain tool that generates images via OpenAI gpt-image-1 (the same
model ChatGPT uses).

The agent calls this tool whenever the user asks for an image, picture,
illustration, drawing, logo, etc. The tool returns a markdown image tag
which the LLM is instructed to include verbatim in its reply — the SPA
renders it inline through ReactMarkdown.
"""
from typing import Optional

from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from ..services.openai_image_service import generate_image
from ..utils.logger import log


class ImageGenInput(BaseModel):
    prompt: str = Field(
        ...,
        description=(
            "Detailed English description of the image to generate. "
            "Include subject, style, lighting, composition, and any "
            "important visual details. The richer the prompt, the "
            "better the result."
        ),
    )
    size: Optional[str] = Field(
        "square",
        description=(
            "Aspect ratio: 'square' (1024x1024), 'portrait'/'tall' "
            "(1024x1536), 'landscape'/'wide' (1536x1024), or 'auto'. "
            "Defaults to square."
        ),
    )
    quality: Optional[str] = Field(
        "hd",
        description="'hd' / 'high' (best), 'standard' / 'medium', or 'low' (faster).",
    )


def _generate_image_tool(
    prompt: str,
    size: Optional[str] = "square",
    quality: Optional[str] = "hd",
) -> str:
    """Generate an image and return a markdown img tag for the agent reply."""
    try:
        result = generate_image(prompt=prompt, size=size, quality=quality)
    except Exception as e:
        log.error(f"[IMAGE_GEN] Failed: {e}")
        return f"Erreur lors de la génération de l'image : {e}"

    url = result["url"]
    # Returning markdown image. The system prompt tells the LLM to include
    # this string verbatim in its reply so ReactMarkdown can render it.
    alt = prompt.strip().replace("]", "").replace("[", "")[:120]
    return (
        f"![{alt}]({url})\n\n"
        f"_Generated with {result['model']} · {result['size']}_"
    )


image_gen_tool = StructuredTool.from_function(
    func=_generate_image_tool,
    name="generate_image",
    description=(
        "Generate a high-quality image from a text description using "
        "OpenAI gpt-image-1 (the same engine as ChatGPT). Use this "
        "whenever the user asks to create, generate, draw, illustrate, "
        "or produce an image, picture, illustration, logo, drawing, "
        "painting, or visual. Always pass a detailed English prompt "
        "with subject, style, lighting and composition — even if the "
        "user wrote in another language. Returns a markdown image tag "
        "that you MUST include verbatim in your reply so the user can "
        "see it."
    ),
    args_schema=ImageGenInput,
)
