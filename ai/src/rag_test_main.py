#ai\src\rag_test_main.py
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Import your RAG routes correctly
from ai.src.agents.bank_chat.api.routes.rag_admin_routes import router as rag_router

app = FastAPI(
    title="RAG Test Server",
    version="1.0.0",
    description="Standalone test server for RAG Admin routes only."
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount your real RAG routes
app.include_router(rag_router)

@app.get("/")
def root():
    return {"message": "RAG Test Server Running"}
