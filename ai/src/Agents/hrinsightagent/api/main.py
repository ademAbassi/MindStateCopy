import shutil
import uuid
from pathlib import Path
from typing import Dict

from fastapi import FastAPI, File, UploadFile, Form, HTTPException
from fastapi.responses import FileResponse

from app.ai.src.agents.hrinsightagent.agent_core.agent import run_agent_from_input


# --------------------------------------------------------------------------- #
# Directories – auto-created, shared with agent
# --------------------------------------------------------------------------- #
UPLOAD_DIR = Path("data/uploads")
OUTPUT_DIR = Path("outputs/reports")          # <-- Same dir the agent writes to
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)


# --------------------------------------------------------------------------- #
# FastAPI App
# --------------------------------------------------------------------------- #
app = FastAPI(
    title="Financial Insight Agent API",
    description="Upload Excel/CSV → Get Financial KPIs + Downloadable PDF Report",
    version="2.0.0",
)


# --------------------------------------------------------------------------- #
# Health Check
# --------------------------------------------------------------------------- #
@app.get("/")
def home() -> Dict[str, str]:
    """Simple health-check endpoint."""
    return {"message": "POST /process with file + title to generate report"}


# --------------------------------------------------------------------------- #
# Upload & Process File
# --------------------------------------------------------------------------- #
@app.post("/process")
async def process_file(
    file: UploadFile = File(..., description="Excel (.xlsx) or CSV file"),
    title: str = Form("Q4 2025 Financial Report", description="Title for the PDF report")
) -> Dict[str, object]:
    """
    1. Validate file type
    2. Save upload securely
    3. Run agent with injected OUTPUT_DIR
    4. Return KPIs + download URL
    """
    # 1. Validate extension
    if not file.filename.lower().endswith((".xlsx", ".csv")):
        raise HTTPException(status_code=400, detail="Only .xlsx or .csv files are allowed.")

    # 2. Save uploaded file with unique name
    file_id = uuid.uuid4().hex[:8]
    filename = f"{file_id}_{file.filename}"
    saved_path = UPLOAD_DIR / filename

    try:
        with saved_path.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to save file: {exc}")

    # 3. Run agent with injected output directory
    try:
        result = run_agent_from_input(
            file_path=str(saved_path),
            report_title=title,
            output_dir=OUTPUT_DIR  # <-- Critical: agent saves PDF here
        )
        pdf_path = Path(result["pdf_path"])
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Agent failed: {exc}")

    # Safety: ensure PDF is inside OUTPUT_DIR
    try:
        pdf_path = pdf_path.resolve()
        pdf_path.relative_to(OUTPUT_DIR.resolve())
    except ValueError:
        raise HTTPException(status_code=500, detail="Generated PDF is outside allowed directory.")

    # 4. Return response
    return {
        "message": "Success",
        "kpis": result.get("kpis", {}),
        "download": f"/download/{pdf_path.name}",
        "pdf_filename": pdf_path.name,
    }


# --------------------------------------------------------------------------- #
# Secure Download Endpoint 
# --------------------------------------------------------------------------- #
@app.get("/download/{name}")
def download(name: str) -> FileResponse:
    """
    Serve files **only** from OUTPUT_DIR.
    - Strips any path components (../, /, etc.)
    - Enforces containment
    - 404 if not found or unsafe
    """
    # Extract only basename
    safe_name = Path(name).name
    if not safe_name:
        raise HTTPException(status_code=400, detail="Invalid filename.")

    safe_path = (OUTPUT_DIR / safe_name).resolve()

    # Enforce: must be inside OUTPUT_DIR
    try:
        safe_path.relative_to(OUTPUT_DIR.resolve())
    except ValueError:
        raise HTTPException(status_code=404, detail="File not found.")

    if not safe_path.is_file():
        raise HTTPException(status_code=404, detail="File not found.")

    return FileResponse(
        path=str(safe_path),
        filename=safe_name,
        media_type="application/pdf"
    )