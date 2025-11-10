# ai/src/agents/recruiter/run_api.py
import uvicorn
from ai.src.agents.recruiter.utils.logger import log


""" Usage: python -m ai.src.agents.recruiter.run_api """
if __name__ == "__main__":
    log.info("🚀 Starting Recruiter Agent API server...")
    uvicorn.run(
        "ai.src.agents.recruiter.api:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )
