"""
Local test runner for Finance Agent - Run with uvicorn
Usage: python run_local_test.py
"""
import uvicorn
import sys
from pathlib import Path

# Add project root to path
project_root = Path(__file__).parent.parent.parent.parent
sys.path.insert(0, str(project_root))

if __name__ == "__main__":
    print("🚀 Starting Finance Agent local test server...")
    print("📍 API docs will be available at: http://localhost:8001/docs")
    print("🔧 Finance Agent endpoints: http://localhost:8001/api/finance_agent/")
    print("\n⚠️  Make sure to set environment variables:")
    print("   - OPENAI_API_KEY")
    print("   - DATABASE_URL (or use SQLite for testing)")
    print("   - MINIO_URL, MINIO_ACCESS_KEY, MINIO_SECRET_KEY")
    print("\n" + "="*60 + "\n")
    
    uvicorn.run(
        "ai.src.main:app",
        host="0.0.0.0",
        port=8001,
        reload=True,
        log_level="info"
    )
