import json
import os
from typing import List
from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from fastapi.responses import JSONResponse
from fastapi.responses import PlainTextResponse
from ai.src.agents.govflow.db.models import DocumentAnalysis
from ai.src.agents.govflow.services.agent import GovFlowAgentService
from ai.src.agents.govflow.db.db_utils import get_document, get_analysis, get_all_documents, save_analysis, save_analysis_task


router = APIRouter(prefix="/ai/govflow", tags=["GovFlow"])

UPLOAD_DIR = "uploads/govflow"
os.makedirs(UPLOAD_DIR, exist_ok=True)

# Initialisation de l'agent GovFlow
agent = GovFlowAgentService()

# --- UPLOAD + ANALYSE --- #
# @router.post("/analyze")
# async def analyze_uploaded_document(file: UploadFile = File(...)):
#     ext = file.filename.split(".")[-1].lower()

#     if ext not in ["pdf", "txt", "docx"]:
#         raise HTTPException(status_code=400, detail="Format non supporté")

#     # Sauvegarder temporairement le fichier dans un répertoire local
#     file_path = os.path.join(UPLOAD_DIR, file.filename)
#     with open(file_path, "wb") as f:
#         f.write(await file.read())
        
#      # Exécuter l'analyse
#     try:
#         result = agent.analyze_document(file_path)
#         if result is None:
#             raise HTTPException(status_code=500, detail="Document analysis failed.")
        
        
#          # Sauvegarder l'analyse dans la base de données
#         document_id = result["document_id"]
#         analysis_data = result["analysis"]
#         save_analysis(document_id, analysis_data)

#         return JSONResponse(content={"message": "Document analyzed successfully", "analysis": analysis_data}, status_code=200)
#     except Exception as e:
#         raise HTTPException(status_code=500, detail=str(e))


# ============================================================
#  2) Analyse basée sur une tâche spécifique (résumé, type…)
# ============================================================
# @router.post("/task")
# async def analyze_with_task(
#     user_query: str = Form(...),
#     file: UploadFile = File(...)
# ):
#     """Analyse un document avec une tâche précise demandée par l'utilisateur."""
#     try:
#         # temp_path = os.path.join(tempfile.gettempdir(), f"{uuid4()}_{file.filename}")
        
#         ext = file.filename.split(".")[-1].lower()

#         if ext not in ["pdf", "txt", "docx"]:
#             raise HTTPException(status_code=400, detail="Format non supporté")

#         # Sauvegarder temporairement le fichier dans un répertoire local
#         file_path = os.path.join(UPLOAD_DIR, file.filename)
#         with open(file_path, "wb") as f:
#             f.write(await file.read())
            
       
#         result = agent.analyze_document_task(file_path, user_query)

#         if not result:
#             raise HTTPException(status_code=500, detail="Analysis task failed.")

#         # Sauvegarde en base
#         analysis_obj = save_analysis_task(
#             result["document_id"],
#             result["analysis_data"]
#         )

#         return {
#             "message": "Task analysis completed",
#             "document_id": result["document_id"],
#             "result": result["analysis_data"],
#             "analysis_id": analysis_obj.id
#         }

#     except Exception as e:
#         raise HTTPException(status_code=500, detail=str(e))


# NEW: upload multiple achats files
@router.post("/upload-achats", response_class=JSONResponse)
async def upload_multiple_achats(files: List[UploadFile] = File(...)):
    """
    Upload plusieurs fichiers ACHATS:
    - extract
    - classify + normalize (LLM)
    - save DB achats_normalises
    - upload original + normalized vers MinIO Fiscal & Accounting/achats
    """
    try:
        saved_paths = []
        for f in files:
            ext = f.filename.split(".")[-1].lower()
            if ext not in ["pdf", "xlsx", "xls", "csv"]:
                raise HTTPException(
                    status_code=400,
                    detail=f"Format non supporté pour {f.filename}"
                )

            file_path = os.path.join(UPLOAD_DIR, f.filename)
            with open(file_path, "wb") as out:
                out.write(await f.read())

            saved_paths.append(file_path)

        result = agent.upload_achats_files(saved_paths)
        return JSONResponse(content=result)

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/task", response_class=PlainTextResponse)
async def analyze_with_task(
    user_query: str = Form(...),
    file: UploadFile = File(...)
):
    try:
        ext = file.filename.split(".")[-1].lower()
        if ext not in ["pdf","xlsx", "xls", "txt", "docx", "csv"]:
            raise HTTPException(status_code=400, detail="Format non supporté")

        file_path = os.path.join(UPLOAD_DIR, file.filename)
        with open(file_path, "wb") as f:
            f.write(await file.read())

        result = agent.analyze_document_task(file_path, user_query)
        if not result:
            raise HTTPException(status_code=500, detail="Analysis task failed.")

        analysis_data = result.get("analysis_data")

        # ✅ si analysis_data est un dict → on renvoie juste le texte naturel
        if isinstance(analysis_data, dict):
            ai_answer = analysis_data.get("result")
            if ai_answer:
                return ai_answer

        # ✅ fallback : renvoyer brut si structure inattendue
        return str(analysis_data)

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))



# # --- GET ALL DOCUMENTS --- #
# @router.get("/documents")
# def fetch_all_documents():
#     docs = get_all_documents()
#     return docs


# # --- GET DOCUMENT --- #
# @router.get("/document/{id}")
# def fetch_document(id: int):
#     doc = get_document(id)
#     if not doc:
#         raise HTTPException(404, "Document introuvable")
#     return doc


# @router.get("/analysis/{document_id}")
# def fetch_analysis(document_id: int):
#     analysis = get_analysis(document_id)
#     if not analysis:
#         raise HTTPException(404, "Analyse introuvable")
#     return analysis


# @router.get("/resumes/{document_id}")
# def get_resume(document_id: int):

#     from ai.src.agents.govflow.db.db_utils import get_analysis

#     analysis = get_analysis(document_id)          

#     if not analysis:
#         raise HTTPException(status_code=404, detail="Aucun document analysé avec cet ID")

#     if not analysis.resume:
#         raise HTTPException(status_code=404, detail="Résumé vide ou non généré")

#     return {
#         "document_id": document_id,
#         "resume": analysis.resume.strip()         
#     }
    
# @router.get("/informations-cles/{document_id}")
# def get_informations_cles(document_id: int):
#     analysis = get_analysis(document_id)
#     if not analysis:
#         raise HTTPException(status_code=404, detail="Aucun document analysé avec cet ID")
#     if not analysis.informations_cles:
#         raise HTTPException(status_code=404, detail="Aucune information clé trouvée")

#     try:
#         infos = json.loads(analysis.informations_cles)
#     except json.JSONDecodeError:
#         raise HTTPException(status_code=500, detail="Erreur de parsing JSON des informations clés")

#     return {
#         "document_id": document_id,
#         "informations_cles": infos
#     }

# @router.get("/services-concernes/{document_id}")
# def get_service_concerne(document_id: int):
#     analysis = get_analysis(document_id)
#     if not analysis:
#         raise HTTPException(status_code=404, detail="Aucun document analysé avec cet ID")
#     if not analysis.service_concerne:
#         raise HTTPException(status_code=404, detail="Aucun service concerné défini")

#     return {
#         "document_id": document_id,
#         "service_concerne": analysis.service_concerne.strip()
#     }

