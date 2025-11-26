# ai/src/test_ayet.py
from fastapi import FastAPI, APIRouter
from fastapi.middleware.cors import CORSMiddleware

from src.agents.bank_chat.api.routes import router as bank_chat_router
from src.agents.bank_chat.api.rag_routes import router as rag_router  # only if you added the new RAG routes

from dotenv import load_dotenv
load_dotenv()

app = FastAPI(title="Ayet — Bank Chat + RAG Testing Server")

origins = ["http://localhost", "http://127.0.0.1", "http://localhost:3000"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Only the routers YOU are working on
api_router = APIRouter(prefix="/ayet", tags=["Ayet"])

api_router.include_router(bank_chat_router, prefix="/bank-chat", tags=["BankChat"])
api_router.include_router(rag_router, prefix="/rag", tags=["RAG"])

app.include_router(api_router)

@app.get("/")
def root():
    return {
        "message": "Ayet Test Server running",
        "routes": [
            "/ayet/bank-chat/initialize",
            "/ayet/bank-chat/talk/{session_id}",
            "/ayet/rag/upload",
            "/ayet/rag/query"
        ]
    }
