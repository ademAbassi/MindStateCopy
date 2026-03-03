import os

import openai
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ai.src.clients.llm_middleware import LlmMonitorMiddleware
from ai.src.data.db import get_db


router = APIRouter(prefix="/embed", tags=["Embed"])


openai.api_key = os.getenv("OPENAI_API_KEY")

@router.post("/")
async def embed_text(user_id: str, text: str, model: str = "text-embedding-3-small", db: Session = Depends(get_db)):
    response = openai.Embedding.create(model="text-embedding-3-small", input=text)

    input_tokens = response["usage"]["total_tokens"]
    LlmMonitorMiddleware.log_usage(
        db,
        user_id,
        model,
        "embedding",
        input_tokens,
        0,
    )

    return {"embedding": response["data"][0]["embedding"]}