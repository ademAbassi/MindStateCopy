import os

import openai
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ai.src.clients.openai_middleware import OpenAIMonitorMiddleware
from ai.src.clients.vector.qdrant_storage import query_similar, upsert_text
from ai.src.data.db import get_db
from ai.src.utils.embeddings import embed_text as generate_embedding

router = APIRouter(prefix="/chat_embed", tags=["Chat"])

openai.api_key = os.getenv("OPENAI_API_KEY")


class MessageRequest(BaseModel):
    client_id: str
    user_message: str


# TODO refactor or delete
@router.post("/")
async def chat(
        req: MessageRequest,
        x_client_id: str = Header(None),
        authorization: str = Header(None),
        db: Session = Depends(get_db),
):
    if authorization != f"Bearer {os.getenv('SERVICE_API_KEY')}":
        raise HTTPException(status_code=401, detail="invalid service auth")

    client_id = req.client_id or x_client_id
    if not client_id:
        raise HTTPException(status_code=400, detail="client_id required")

    q_emb = generate_embedding(req.user_message)
    similar = query_similar(client_id, q_emb, limit=4)
    context = "\n".join([s.payload.get("text", "") for s in similar])

    messages = [
        {"role": "system", "content": "You are an assistant..."},
        {"role": "system", "content": f"Client context:\n{context}"},
        {"role": "user", "content": req.user_message},
    ]

    response = openai.ChatCompletion.create(model="gpt-4o-mini", messages=messages)

    answer = response.choices[0].message.content
    usage = response["usage"]
    OpenAIMonitorMiddleware.log_usage(
        db,
        client_id,
        "gpt-4o-mini",
        "chat",
        usage["prompt_tokens"],
        usage["completion_tokens"],
    )

    upsert_text(
        client_id,
        f"USER: {req.user_message}\nASSISTANT: {answer}",
        generate_embedding(req.user_message + " " + answer),
    )
    return {"response": answer, "context_count": len(similar)}
