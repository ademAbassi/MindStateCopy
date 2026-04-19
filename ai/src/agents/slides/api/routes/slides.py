# ai/src/agents/slides/api/routes/slides.py
from fastapi import APIRouter, HTTPException

from ..schemas.slides import GenerateSlidesRequest, GenerateSlidesResponse
from ...services.slides_service import generate_deck
from .....utils.logger import log

router = APIRouter(prefix="/api/slides", tags=["Slides Agent"])


@router.post("/generate", response_model=GenerateSlidesResponse)
def generate(payload: GenerateSlidesRequest):
    """
    Generate a branded slide deck from a natural-language prompt.

    Powered by MindState AI Nova (Nebius Token Factory / Qwen 3.5 fast MoE).
    Returns a structured deck ready to be rendered + exported as PDF/PPTX
    on the client.
    """
    try:
        return generate_deck(payload)
    except ValueError as e:
        log.warning(f"[SLIDES] /generate validation error: {e}")
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:   # noqa: BLE001
        log.exception(f"[SLIDES] /generate failed: {e}")
        raise HTTPException(status_code=500, detail="Slide generation failed")
