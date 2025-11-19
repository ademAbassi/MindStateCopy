import json
import os
from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse
from ai.src.agents.govflow.db.models import DocumentAnalysis
from ai.src.agents.govflow.services.agent import GovFlowAgentService
from ai.src.agents.govflow.db.db_utils import get_document, get_analysis, get_all_documents

router = APIRouter(prefix="/govflow", tags=["GovFlow"])

UPLOAD_DIR = "uploads/govflow"
os.makedirs(UPLOAD_DIR, exist_ok=True)

# Initialisation de l'agent GovFlow
agent = GovFlowAgentService()

# --- UPLOAD + ANALYSE --- #
@router.post("/analyze")
async def analyze_uploaded_document(file: UploadFile = File(...)):
    ext = file.filename.split(".")[-1].lower()

    if ext not in ["pdf", "txt", "docx"]:
        raise HTTPException(status_code=400, detail="Format non supporté")

    # Sauvegarder temporairement le fichier dans un répertoire local
    file_path = os.path.join(UPLOAD_DIR, file.filename)
    with open(file_path, "wb") as f:
        f.write(await file.read())
        
     # Exécuter l'analyse
    try:
        result = agent.analyze_document(file_path)
        return JSONResponse({
            "status": "ok",
            "message": "Analyse effectuée",
            "analyze_document": result  
        })
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    

# @router.post("/analyze")
# async def analyze_uploaded_document(file: UploadFile = File(...)):
#     ext = file.filename.split(".")[-1].lower()

#     # Vérification du format de fichier
#     if ext not in ["pdf", "txt", "docx"]:
#         raise HTTPException(status_code=400, detail="Format non supporté")

#     # Charger le fichier en mémoire (sans le sauvegarder localement)
#     file_content = await file.read()

#     # Utiliser GovFlowFileService pour uploader le fichier directement depuis la mémoire
#     try:
#         upload_response = agent.file_service.upload_to_storage_in_memory(file.filename, file_content)
#         file_url = upload_response["file_url"]
#         print(f"[Upload] File uploaded to MinIO with URL: {file_url}")
        
#         # Appeler l'analyse sur le fichier uploadé depuis MinIO
#         result = agent.analyze_document(file_url)  # Passez l'URL du fichier à l'agent pour l'analyse
#         return JSONResponse({"status": "ok", "message": "Analyse effectuée"})
#     except Exception as e:
#         raise HTTPException(status_code=500, detail=str(e))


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


@router.get("/analysis/{document_id}")
def fetch_analysis(document_id: int):
    analysis = get_analysis(document_id)
    if not analysis:
        raise HTTPException(404, "Analyse introuvable")
    return analysis


@router.get("/resumes/{document_id}")
def get_resume(document_id: int):

    from ai.src.agents.govflow.db.db_utils import get_analysis

    analysis = get_analysis(document_id)          

    if not analysis:
        raise HTTPException(status_code=404, detail="Aucun document analysé avec cet ID")

    if not analysis.resume:
        raise HTTPException(status_code=404, detail="Résumé vide ou non généré")

    return {
        "document_id": document_id,
        "resume": analysis.resume.strip()         
    }
    
@router.get("/informations-cles/{document_id}")
def get_informations_cles(document_id: int):
    analysis = get_analysis(document_id)
    if not analysis:
        raise HTTPException(status_code=404, detail="Aucun document analysé avec cet ID")
    if not analysis.informations_cles:
        raise HTTPException(status_code=404, detail="Aucune information clé trouvée")

    try:
        infos = json.loads(analysis.informations_cles)
    except json.JSONDecodeError:
        raise HTTPException(status_code=500, detail="Erreur de parsing JSON des informations clés")

    return {
        "document_id": document_id,
        "informations_cles": infos
    }

@router.get("/services-concernes/{document_id}")
def get_service_concerne(document_id: int):
    analysis = get_analysis(document_id)
    if not analysis:
        raise HTTPException(status_code=404, detail="Aucun document analysé avec cet ID")
    if not analysis.service_concerne:
        raise HTTPException(status_code=404, detail="Aucun service concerné défini")

    return {
        "document_id": document_id,
        "service_concerne": analysis.service_concerne.strip()
    }