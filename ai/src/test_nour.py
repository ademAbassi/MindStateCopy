# ai/src/agents/legal_agent/run_api.py
import uvicorn
from fastapi import FastAPI

from ai.src.agents.legal_agent.api.routes.legal_agent import router

# Create FastAPI app
app = FastAPI(title="Legal Agent API", version="1.0.0")

# Include the legal agent router
app.include_router(router)


@app.get("/")
async def root():
    """Health check endpoint."""
    return {"message": "Legal Agent API is running"}


if __name__ == "__main__":
    print("Starting Legal Agent API...")
    print("API Documentation: http://localhost:8000/docs")
    uvicorn.run(app, host="0.0.0.0", port=8000)