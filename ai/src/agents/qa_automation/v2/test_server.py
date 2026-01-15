"""
Minimal FastAPI test server for QA Automation Agent v2 (MCP-based)

This server ONLY exposes v2 endpoints for safe testing with Swagger UI.
No dependencies on the full platform.

Usage:
    # From the app directory
    cd c:\\Users\\MSI\\Documents\\MINDSTATE\\app
    python -m ai.src.agents.qa_automation.v2.test_server
    
    # Or with uvicorn
    uvicorn ai.src.agents.qa_automation.v2.test_server:app --reload --port 8001

Access Swagger UI at: http://localhost:8001/docs
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import logging

# Configure logging
logging.basicConfig(level=logging.INFO)
log = logging.getLogger(__name__)

# Import only v2 routes
from ai.src.agents.qa_automation.v2.api.routes.qa_routes import router_v2

# Create minimal FastAPI app
app = FastAPI(
    title="QA Automation Agent v2 - Test Server",
    description="Minimal server for testing v2 (MCP-based) QA automation endpoints",
    version="2.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins for testing
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include v2 routes
app.include_router(router_v2)
log.info("✅ QA Agent v2 routes loaded")


@app.get("/")
def root():
    """Root endpoint with API information"""
    return {
        "name": "QA Automation Agent v2 Test Server",
        "version": "2.0.0",
        "status": "running",
        "swagger_ui": "http://localhost:8001/docs",
        "endpoints": {
            "initialize": "POST /api/qa-agent-v2/initialize",
            "talk": "POST /api/qa-agent-v2/talk/{session_id}",
            "history": "GET /api/qa-agent-v2/history/{session_id}",
            "delete_history": "DELETE /api/qa-agent-v2/history/{session_id}",
            "health": "GET /api/qa-agent-v2/health"
        },
        "instructions": {
            "step_1": "Go to /docs for Swagger UI",
            "step_2": "POST /api/qa-agent-v2/initialize to get a session_id",
            "step_3": "POST /api/qa-agent-v2/talk/{session_id} with user_input to interact"
        }
    }


@app.get("/health")
def server_health():
    """Server health check"""
    return {
        "status": "healthy",
        "server": "qa_agent_v2_test_server",
        "version": "2.0.0"
    }


if __name__ == "__main__":
    import uvicorn
    
    print("\n" + "="*80)
    print("  QA AUTOMATION AGENT V2 - SWAGGER TEST SERVER")
    print("="*80)
    print("\n📝 Swagger UI: http://localhost:8001/docs")
    print("🔗 API Base: http://localhost:8001/api/qa-agent-v2/")
    print("\n⚠️  Prerequisites:")
    print("  ✓ OPENAI_API_KEY in ai/.env file")
    print("  ✓ Node.js/npx installed (for Chrome DevTools MCP)")
    print("  ✓ Database running (for chat history)")
    print("\n🚀 Starting server on port 8001...\n")
    
    uvicorn.run(
        "ai.src.agents.qa_automation.v2.test_server:app",
        host="0.0.0.0",
        port=8001,
        reload=True,
        log_level="info"
    )
