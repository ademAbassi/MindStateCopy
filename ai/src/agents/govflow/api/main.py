
from fastapi import FastAPI
from ai.src.agents.govflow.api.router import router as govflow_router

app = FastAPI(title="GovFlow AI")

app.include_router(govflow_router)

@app.get("/ai")
def root():
    return {"message": "GovFlow API is running"}
