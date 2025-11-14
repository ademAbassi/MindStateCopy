import shutil
import uuid
from pathlib import Path
from typing import Dict
from fastapi import FastAPI, File, UploadFile, Form, HTTPException
from fastapi.responses import FileResponse , JSONResponse

#from src.agents.hrinsightagent.agent_core.agent import run_agent_from_input

# ────── MinIO integration ──────
from app.ai.src.agents.hrinsightagent.agent_core.agent import run_agent_from_input
from src.clients.object.minio_storage import upload_file, get_presigned_url
import os
# --------------------------------------------------------------------------- #
# Directories 
# --------------------------------------------------------------------------- #
#UPLOAD_DIR = Path("data/uploads")
#OUTPUT_DIR = Path("outputs/reports")          
UPLOAD_DIR = Path("data/uploads").resolve()
OUTPUT_DIR = Path("outputs/reports").resolve()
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
def process_file(
    file: UploadFile = File(..., description="Excel (.xlsx) or CSV file"),
    title: str = Form("Q4 2025 Financial Report", description="Title for the PDF report")
) -> Dict[str, object]:
    """
    Endpoint to process uploaded financial file:
    1. Validate and save the uploaded file securely.
    2. Run the agent to read file, calculate KPIs, and generate PDF report.
    3. Return KPIs, success message, and PDF download URL/filename.
    """
    # 1. Validate file type
    if not file.filename.lower().endswith((".xlsx", ".csv")):
        raise HTTPException(status_code=400, detail="Only .xlsx or .csv files are allowed.")

    # 2. Save uploaded file securely with unique ID
    file_id = uuid.uuid4().hex[:8]
    safe_filename = f"{file_id}_{file.filename.replace(' ', '_')}"  # Sanitize name
    saved_path = UPLOAD_DIR / safe_filename

    try:
        with saved_path.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to save file: {exc}")

    # 3. Run the agent synchronously
    try:
        result = run_agent_from_input(
            file_path=str(saved_path),
            report_title=title,
            output_dir=OUTPUT_DIR  # Inject output dir for PDFs
        )
        pdf_path = Path(result["pdf_path"])
    except FileNotFoundError as fnf:
        raise HTTPException(status_code=404, detail=str(fnf))
    except RuntimeError as re:
        raise HTTPException(status_code=500, detail=str(re))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Agent execution failed: {exc}")

    # 4. Prepare response (KPIs from captured global, PDF details)
    return {
        "message": "Processing successful. Report generated.",
        "kpis": result.get("kpis", {}),
        "download_url": f"/download/{pdf_path.name}",  
        "pdf_filename": pdf_path.name
    }

@app.post("/process1")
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
    # 1. Validate 
    if not file.filename.lower().endswith((".xlsx", ".csv")):
        raise HTTPException(status_code=400, detail="Only .xlsx or .csv files are allowed.")

    # 2. Save upload
    file_id = uuid.uuid4().hex[:8]
    filename = f"{file_id}_{file.filename}"
    saved_path = UPLOAD_DIR / filename

    try:
        with saved_path.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to save file: {exc}")

    # 3. Run agent -> PDF

    try:
        result = run_agent_from_input(
            file_path=str(saved_path),
            report_title=title,
            output_dir=OUTPUT_DIR  
        )
        pdf_path = Path(result["pdf_path"])
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Agent failed: {exc}")

    # 4. **Upload PDF to MinIO**
    try:
        
        minio_url = upload_file(pdf_path)           
        signed    = get_presigned_url(pdf_path.name)

    except ValueError:
        raise HTTPException(status_code=500, detail="Generated PDF is outside allowed directory.")


    # 5. Respond
    return JSONResponse({
        "message": "Success",
        "kpis": result.get("kpis", {}),
        "pdf_url": minio_url,               
        "presigned_url": signed,            
        "pdf_filename": pdf_path.name,
    })

# --------------------------------------------------------------------------- #
#  Download From MinIO
# --------------------------------------------------------------------------- #
@app.get("/download/{name}")
def download(name: str) -> FileResponse:
    safe_name = Path(name).name
    if not safe_name:
        raise HTTPException(status_code=400, detail="Invalid filename.")

    safe_path = (OUTPUT_DIR / safe_name).resolve()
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

