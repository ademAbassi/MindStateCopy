import os
from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse

from ai.src.agents.govflow.services.agent import analyze_document
from ai.src.agents.govflow.db.db_utils import get_document, get_analysis, get_all_documents

router = APIRouter(prefix="/govflow", tags=["GovFlow"])


UPLOAD_DIR = "uploads/govflow"
os.makedirs(UPLOAD_DIR, exist_ok=True)


# --- UPLOAD + ANALYSE --- #
@router.post("/analyze")
async def analyze_uploaded_document(file: UploadFile = File(...)):
    ext = file.filename.split(".")[-1].lower()

    if ext not in ["pdf", "txt", "docx"]:
        raise HTTPException(status_code=400, detail="Format non supporté")

    # Save file
    file_path = os.path.join(UPLOAD_DIR, file.filename)
    with open(file_path, "wb") as f:
        f.write(await file.read())

    # Run agent
    try:
        result = analyze_document(file_path)
        return JSONResponse({"status": "ok", "message": "Analyse effectuée"})
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))



# --- GET ALL DOCUMENTS --- #
@router.get("/documents")
def fetch_all_documents():
    docs = get_all_documents()
    return docs


# --- GET DOCUMENT --- #
@router.get("/document/{id}")
def fetch_document(id: int):
    doc = get_document(id)
    if not doc:
        raise HTTPException(404, "Document introuvable")
    return doc


# --- GET ANALYSIS --- #
@router.get("/analysis/{document_id}")
def fetch_analysis(document_id: int):
    analysis = get_analysis(document_id)
    if not analysis:
        raise HTTPException(404, "Analyse introuvable")
    return analysis
