# main.py
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Import your router
from ai.src.agents.doc_insight.api.routes.documents import router as documents_router

app = FastAPI(
    title="MindState AI Backend",
    version="1.0.0"
)

# CORS if needed
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],       
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# === Register your router ===
app.include_router(documents_router)

@app.get("/")
def root():
    return {"message": "Backend running"}
