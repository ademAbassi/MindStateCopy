# from datetime import datetime
# from typing import Optional

# from fastapi import FastAPI, Header, HTTPException, Depends, Query, APIRouter
# from sqlalchemy import create_engine
# from sqlalchemy.orm import sessionmaker, Session
# from ai.src.data.models import Base, OpenAIUsage
# from pydantic import BaseModel

# from ai.src.routes import documents, agents, clients
# #from .db import database
# from ai.src.clients.middleware import OpenAIMonitorMiddleware
# from ai.src.clients.qdrant import query_similar, upsert_text
# import os, openai

# from dotenv import load_dotenv
# load_dotenv()

# # Database URL (PostgreSQL by default)
# DATABASE_URL = os.getenv("DATABASE_URL")

# engine = create_engine(DATABASE_URL)
# SessionLocal = sessionmaker(bind=engine)
# Base.metadata.create_all(bind=engine)

# app = FastAPI(title="MindState AI FastAPI LLM Engine")

# app.include_router(agents.router)
# app.include_router(clients.router)
# #app.include_router(chat.router) TODO
# app.include_router(documents.router)

# app.add_middleware(OpenAIMonitorMiddleware, db_session_factory=SessionLocal)


# # Inclure les routes
# app.include_router(agents.router)
# app.include_router(clients.router)

# # Connexion / déconnexion à la DB
# @app.on_event("startup")
# async def startup():
#     if not database.is_connected:
#         await database.connect()

# @app.on_event("shutdown")
# async def shutdown():
#     if database.is_connected:
#         await database.disconnect()

# @app.get("/")
# async def root():
#     return {"message": "API locale sans IA est opérationnelle "}

#




# openai.api_key = os.getenv("OPENAI_API_KEY")

# router = APIRouter(prefix="/ai", tags=["AI"])

# def get_db():
#     db = SessionLocal()
#     try:
#         yield db
#     finally:
#         db.close()

# class MessageRequest(BaseModel):
#     client_id: str
#     user_message: str

# @app.post("/chat")
# async def chat(req: MessageRequest, x_client_id: str = Header(None), authorization: str = Header(None), db=Depends(get_db)):
#     # Basic service-to-service auth
#     if authorization != f"Bearer {os.getenv('SERVICE_API_KEY')}":
#         raise HTTPException(status_code=401, detail="invalid service auth")

#     # Use client_id from body or header
#     client_id = req.client_id or x_client_id
#     if not client_id:
#         raise HTTPException(400, "client_id required")

#     q_emb = embed_text(req.user_message)
#     similar = query_similar(client_id, q_emb, limit=4)
#     context = "\n".join([s.payload.get("text","") for s in similar])

#     messages = [
#         {"role":"system", "content": "You are an assistant..."},
#         {"role":"system", "content": f"Client context:\n{context}"},
#         {"role":"user", "content": req.user_message}
#     ]

#     response = openai.ChatCompletion.create(
#         model="gpt-4o-mini", # gpt-5
#         messages=messages)

#     answer = response.choices[0].message.content

#     usage = response["usage"]
#     OpenAIMonitorMiddleware.log_usage(
#         db, client_id, "gpt-4o-mini", "chat",
#         usage["prompt_tokens"], usage["completion_tokens"]
#     )

#     upsert_text(client_id, f"USER: {req.user_message}\nASSISTANT: {answer}", embed_text(req.user_message + " " + answer))
#     return {"response": answer, "context_count": len(similar)}

# @app.post("/embed")
# async def embed_text(user_id: str, text: str, db=Depends(get_db)):
#     response = openai.Embedding.create(
#         model="text-embedding-3-small",
#         input=text
#     )

#     input_tokens = response["usage"]["total_tokens"]
#     OpenAIMonitorMiddleware.log_usage(
#         db, user_id, "text-embedding-3-small", "embedding",
#         input_tokens, 0
#     )

#     return {"embedding": response["data"][0]["embedding"]}


# @app.get("/usage/{user_id}")
# async def get_usage(
#         user_id: str,
#         db: Session = Depends(get_db),
#         model: Optional[str] = Query(None, description="Filter by model name"),
#         usage_type: Optional[str] = Query(None, description="Filter by 'chat' or 'embedding'"),
#         start_date: Optional[datetime] = Query(None, description="Start date (ISO format)"),
#         end_date: Optional[datetime] = Query(None, description="End date (ISO format)")
# ):
#     query = db.query(OpenAIUsage).filter(OpenAIUsage.user_id == user_id)

#     if model:
#         query = query.filter(OpenAIUsage.model == model)
#     if usage_type:
#         query = query.filter(OpenAIUsage.usage_type == usage_type)
#     if start_date:
#         query = query.filter(OpenAIUsage.timestamp >= start_date)
#     if end_date:
#         query = query.filter(OpenAIUsage.timestamp <= end_date)

#     usage_records = query.all()

#     total_input = sum(u.input_tokens for u in usage_records)
#     total_output = sum(u.output_tokens for u in usage_records)
#     total_cost = sum(u.cost_usd for u in usage_records)

#     # Group by model for detailed breakdown
#     breakdown = {}
#     for u in usage_records:
#         if u.model not in breakdown:
#             breakdown[u.model] = {"calls": 0, "tokens": 0, "cost": 0.0}
#         breakdown[u.model]["calls"] += 1
#         breakdown[u.model]["tokens"] += (u.input_tokens + (u.output_tokens or 0))
#         breakdown[u.model]["cost"] += u.cost_usd

#     return {
#         "user_id": user_id,
#         "filters": {
#             "model": model,
#             "usage_type": usage_type,
#             "start_date": start_date,
#             "end_date": end_date
#         },
#         "total_requests": len(usage_records),
#         "total_input_tokens": total_input,
#         "total_output_tokens": total_output,
#         "total_cost_usd": round(total_cost, 6),
#         "by_model": breakdown,
#     }


# @app.get("/usage")
# async def get_all_usage(
#         db: Session = Depends(get_db),
#         model: Optional[str] = Query(None, description="Filter by model name"),
#         usage_type: Optional[str] = Query(None, description="Filter by 'chat' or 'embedding'"),
#         start_date: Optional[datetime] = Query(None, description="Start date (ISO format)"),
#         end_date: Optional[datetime] = Query(None, description="End date (ISO format)")
# ):
#     query = db.query(OpenAIUsage)

#     if model:
#         query = query.filter(OpenAIUsage.model == model)
#     if usage_type:
#         query = query.filter(OpenAIUsage.usage_type == usage_type)
#     if start_date:
#         query = query.filter(OpenAIUsage.timestamp >= start_date)
#     if end_date:
#         query = query.filter(OpenAIUsage.timestamp <= end_date)

#     usage_records = query.all()

#     # Aggregate totals per user
#     user_summary = {}
#     for u in usage_records:
#         if u.user_id not in user_summary:
#             user_summary[u.user_id] = {
#                 "total_calls": 0,
#                 "total_input_tokens": 0,
#                 "total_output_tokens": 0,
#                 "total_cost_usd": 0.0,
#                 "models_used": set(),
#             }
#         user_summary[u.user_id]["total_calls"] += 1
#         user_summary[u.user_id]["total_input_tokens"] += u.input_tokens
#         user_summary[u.user_id]["total_output_tokens"] += (u.output_tokens or 0)
#         user_summary[u.user_id]["total_cost_usd"] += u.cost_usd
#         user_summary[u.user_id]["models_used"].add(u.model)

#     # Convert sets to lists for JSON serialization
#     for user_id, summary in user_summary.items():
#         summary["models_used"] = list(summary["models_used"])
#         summary["total_cost_usd"] = round(summary["total_cost_usd"], 6)

#     total_system_cost = sum(u["total_cost_usd"] for u in user_summary.values())

#     return {
#         "filters": {
#             "model": model,
#             "usage_type": usage_type,
#             "start_date": start_date,
#             "end_date": end_date,
#         },
#         "total_users": len(user_summary),
#         "total_system_cost_usd": round(total_system_cost, 6),
#         "users": user_summary,
#     }

#########

from fastapi import FastAPI
from ai.src.data.db import database
from fastapi.middleware.cors import CORSMiddleware  # Add this import
from ai.src.routes import agents, clients
import asyncio

app = FastAPI(title="Local Test API")
# Autoriser les origines du frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include the routes for agents and clients
app.include_router(agents.router)
app.include_router(clients.router)

# DB connection and disconnection events
@app.on_event("startup")
async def startup():
    if not database.is_connected:
        await database.connect()

@app.on_event("shutdown")
async def shutdown():
    if database.is_connected:
        await database.disconnect()

@app.get("/")
async def root():
    return {"message": "API locale sans IA est opérationnelle "}