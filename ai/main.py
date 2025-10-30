from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel
from .utils import embed_text
from .qdrant_client import query_similar, upsert_text
import os, openai

app = FastAPI()
openai.api_key = os.getenv("OPENAI_API_KEY")

class MessageRequest(BaseModel):
    client_id: str
    user_message: str

@app.post("/chat")
async def chat(req: MessageRequest, x_client_id: str = Header(None), authorization: str = Header(None)):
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

    resp = openai.ChatCompletion.create(model="gpt-5", messages=messages)
    answer = resp.choices[0].message.content

    upsert_text(client_id, f"USER: {req.user_message}\nASSISTANT: {answer}", embed_text(req.user_message + " " + answer))
    return {"response": answer, "context_count": len(similar)}
