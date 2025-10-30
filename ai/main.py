from fastapi import FastAPI, Header, HTTPException, Depends
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from models import Base, OpenAIUsage
from pydantic import BaseModel

from .middleware import OpenAIMonitorMiddleware
from .utils import embed_text
from .qdrant_client import query_similar, upsert_text
import os, openai

DATABASE_URL = "postgresql://user:password@localhost/openai_monitor"
engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)
Base.metadata.create_all(bind=engine)

app = FastAPI()

app.add_middleware(OpenAIMonitorMiddleware, db_session_factory=SessionLocal)

openai.api_key = os.getenv("OPENAI_API_KEY")

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

class MessageRequest(BaseModel):
    client_id: str
    user_message: str

@app.post("/chat")
async def chat(req: MessageRequest, x_client_id: str = Header(None), authorization: str = Header(None), db=Depends(get_db)):
    # Basic service-to-service auth
    if authorization != f"Bearer {os.getenv('SERVICE_API_KEY')}":
        raise HTTPException(status_code=401, detail="invalid service auth")

    # Use client_id from body or header
    client_id = req.client_id or x_client_id
    if not client_id:
        raise HTTPException(400, "client_id required")

    q_emb = embed_text(req.user_message)
    similar = query_similar(client_id, q_emb, limit=4)
    context = "\n".join([s.payload.get("text","") for s in similar])

    messages = [
        {"role":"system", "content": "You are an assistant..."},
        {"role":"system", "content": f"Client context:\n{context}"},
        {"role":"user", "content": req.user_message}
    ]

    response = openai.ChatCompletion.create(
        model="gpt-4o-mini", # gpt-5
        messages=messages)

    answer = response.choices[0].message.content

    usage = response["usage"]
    OpenAIMonitorMiddleware.log_usage(
        db, client_id, "gpt-4o-mini", "chat",
        usage["prompt_tokens"], usage["completion_tokens"]
    )

    upsert_text(client_id, f"USER: {req.user_message}\nASSISTANT: {answer}", embed_text(req.user_message + " " + answer))
    return {"response": answer, "context_count": len(similar)}

@app.post("/embed")
async def embed_text(user_id: str, text: str, db=Depends(get_db)):
    response = openai.Embedding.create(
        model="text-embedding-3-small",
        input=text
    )

    input_tokens = response["usage"]["total_tokens"]
    OpenAIMonitorMiddleware.log_usage(
        db, user_id, "text-embedding-3-small", "embedding",
        input_tokens, 0
    )

    return {"embedding": response["data"][0]["embedding"]}