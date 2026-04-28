# ai/src/agents/code_builder/api/routes/code_builder.py
from fastapi import APIRouter, HTTPException

from ..schemas.code_builder import GenerateCodeRequest, GenerateCodeResponse
from ...services.code_builder_service import generate_code
from .....utils.logger import log

router = APIRouter(prefix="/api/code-builder", tags=["Code Builder Agent"])


@router.post("/generate", response_model=GenerateCodeResponse)
def generate(payload: GenerateCodeRequest):
    """
    Generate a complete, runnable code project from a natural-language prompt.

    Powered by MindState AI Nova (Nebius Token Factory / Qwen 3.5 fast MoE).
    Returns a structured set of files ready to be displayed, copied,
    downloaded individually, or zipped on the client. Non-streaming by design.
    """
    try:
        return generate_code(payload)
    except ValueError as e:
        log.warning(f"[CODE_BUILDER] /generate validation error: {e}")
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:  # noqa: BLE001
        log.exception(f"[CODE_BUILDER] /generate failed: {e}")
        raise HTTPException(status_code=500, detail="Code generation failed")
