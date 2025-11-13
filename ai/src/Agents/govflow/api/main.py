<<<<<<< HEAD
from fastapi import FastAPI, File, UploadFile, Form, HTTPException
from fastapi.responses import FileResponse
from pathlib import Path
from typing import Dict
import shutil
import uuid
import os

from ai.src.agents.govflow.agent_govflow import run_agent_from_input  # à adapter selon ton agent
from ai.src.config import UPLOAD_DIR, OUTPUT_DIR



# Directories - auto-created, shared with agent
UPLOAD_DIR = Path("data/uploads")
OUTPUT_DIR = Path("outputs/reports")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

# FastAPI App
app = FastAPI(
    title="Financial Insight Agent API",
    description="Upload Excel/CSV + Get Financial KPIs + Downloadable PDF Report",
    version="2.0.0",
)

# Health Check

app = FastAPI()

# ---------------------------------------------------------
# Health Check
# ---------------------------------------------------------
@app.get("/")
def home() -> Dict[str, str]:
    """Simple health-check endpoint."""
    return {"message": "POST /process with file + title to generate report"}

# ---------------------------------------------------------
# Upload & Process File
# ---------------------------------------------------------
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
=======
# import os
import uuid
import shutil
from pathlib import Path
from typing import Dict, Any

from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from ai.src.Agents.govflow.services.agent import analyze_document
from ai.src.Agents.govflow.db.db_utils import SessionLocal, Document, DocumentAnalysis

BASE_DIR = Path(__file__).resolve().parent.parent
UPLOAD_DIR = BASE_DIR / "data" / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


app = FastAPI(
    title="GovFlow Document Analysis API",
    description="Upload and analyze documents using GPT-4 agent.",
    version="1.0.0",
)

#  Allow CORS for frontend access
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home() -> Dict[str, str]:
    """Simple health-check endpoint."""
    return {"message": "GovFlow API is running! Use POST /process to upload and analyze a document."}


@app.post("/process")
async def process_file(file: UploadFile = File(...)) -> Dict[str, Any]:
    """
    Upload a document (.pdf, .docx, .txt), analyze it, and save results in PostgreSQL.
    """

    if not file.filename.lower().endswith((".pdf", ".docx", ".txt")):
        raise HTTPException(status_code=400, detail="Only .pdf, .docx or .txt files are allowed.")

    
>>>>>>> 705f7b9d8e09bc85350c5ec9dad4637e89f07e28
    file_id = uuid.uuid4().hex[:8]
    filename = f"{file_id}_{file.filename}"
    saved_path = UPLOAD_DIR / filename

    try:
        with saved_path.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to save file: {exc}")

<<<<<<< HEAD
    # 3. Run agent with injected output directory
    try:
        result = run_agent_from_input(
            file_path=str(saved_path),
            report_title=title,
            output_dir=OUTPUT_DIR
        )
        pdf_path = Path(result["pdf_path"])
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Agent failed: {exc}")

    # 4. Safety: ensure PDF is inside OUTPUT_DIR
    try:
        pdf_path = pdf_path.resolve()
        pdf_path.relative_to(OUTPUT_DIR.resolve())
    except ValueError:
        raise HTTPException(status_code=500, detail="Generated PDF is outside allowed directory.")

    # 5. Return response
    return {
        "message": "Success",
        "kpis": result.get("kpis", {}),
        "download": f"/download/{pdf_path.name}",
        "pdf_filename": pdf_path.name,
    }

=======
    
    try:
        analyze_document(str(saved_path))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Agent failed to analyze document: {exc}")

    return {"message": "Document processed successfully.", "file_path": str(saved_path)}



@app.get("/documents")
def list_documents() -> Dict[str, Any]:
    """Return all stored documents with their analysis status."""
    session = SessionLocal()
    docs = session.query(Document).all()
    data = [
        {
            "id": d.id,
            "file_path": d.file_path,
            "status": d.status,
            "created_at": d.created_at.isoformat(),
        }
        for d in docs
    ]
    session.close()
    return {"documents": data}


@app.get("/analysis/{document_id}")
def get_analysis(document_id: int):
    """Retrieve a document's analysis details."""
    session = SessionLocal()
    analysis = (
        session.query(DocumentAnalysis)
        .filter(DocumentAnalysis.document_id == document_id)
        .first()
    )

    if not analysis:
        session.close()
        raise HTTPException(status_code=404, detail="No analysis found for this document.")

    data = {
        "document_id": analysis.document_id,
        "type_document": analysis.type_document,
        "auteur": analysis.auteur,
        "date": analysis.date,
        "informations_cles": analysis.informations_cles,
        "resume": analysis.resume,
        "service_concerne": analysis.service_concerne,
        "created_at": analysis.created_at.isoformat(),
    }

    session.close()
    return JSONResponse(content=data)
>>>>>>> 705f7b9d8e09bc85350c5ec9dad4637e89f07e28
