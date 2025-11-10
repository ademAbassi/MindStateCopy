# main.py
import os
import shutil
import uuid
from fastapi import FastAPI, File, UploadFile, Form, HTTPException
from fastapi.responses import FileResponse
from pathlib import Path

from ai.src.Agents.HRInsightAgent.agent_core.agent_f import run_agent_from_input

# === Auto-create folders ===
UPLOAD_DIR = Path("data/uploads")
OUTPUT_DIR = Path("outputs/reports")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(
    title="HR Insight Agent",
    description="Upload file → Get KPIs + PDF",
    version="1.0"
)

@app.get("/")
def home():
    return {"message": "Upload file at POST /process"}

@app.post("/process")
async def process_file(
    file: UploadFile = File(..., description="Excel/CSV file"),
    title: str = Form("Q4 2025 Report", description="PDF title")
):
    # 1. Validate
    if not file.filename.lower().endswith(('.xlsx', '.csv')):
        raise HTTPException(400, "Only .xlsx or .csv")

    # 2. Save file
    file_id = str(uuid.uuid4())[:8]
    saved_path = UPLOAD_DIR / f"{file_id}_{file.filename}"
    try:
        with open(saved_path, "wb") as f:
            shutil.copyfileobj(file.file, f)
    except Exception as e:
        raise HTTPException(500, f"Save failed: {e}")

    # 3. Run agent
    try:
        result = run_agent_from_input(str(saved_path), title)
        pdf_path = result["pdf_path"]
    except Exception as e:
        raise HTTPException(500, f"Agent failed: {e}")

    # 4. Return
    return {
        "message": "Success",
        "kpis": result.get("kpis", {}),
        "download": f"/download/{Path(pdf_path).name}"
    }

@app.get("/download/{name}")
def download(name: str):
    path = OUTPUT_DIR / name
    if not path.exists():
        raise HTTPException(404, "Not found")
    return FileResponse(str(path), filename=path.name)