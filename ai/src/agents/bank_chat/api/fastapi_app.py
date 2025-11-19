#ai\src\agents\bank_chat\api\fastapi_app.py
from fastapi import FastAPI
from ai.src.agents.bank_chat.api.routes import router

app = FastAPI(
    title="Bank Chat API",
    version="0.1.0"
)

app.include_router(router)
