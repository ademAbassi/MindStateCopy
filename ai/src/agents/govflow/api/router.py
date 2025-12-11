import ast
import json
import logging
from math import log
import os
from ai.src.clients.object.minio_storage import list_objects
from pydantic import BeforeValidator
import uuid
from pydantic.json_schema import SkipJsonSchema
from typing import Annotated,  List, Dict, Any
from ai.src.agents.govflow.api.schemas import  FiscalAchatResponse, GovFlowHistoryResponse, GovFlowMessage
from fastapi import APIRouter, UploadFile, File,Form, HTTPException, Depends
from fastapi.responses import JSONResponse, PlainTextResponse, FileResponse
from ai.src.agents.govflow.db.models import DocumentAnalysis, FiscalAchat
from ai.src.agents.govflow.services.agent import GovFlowAgentService
from ai.src.agents.govflow.db.db_utils import get_document, get_analysis, get_all_documents, save_analysis, save_analysis_task
from langchain_core.messages import HumanMessage, AIMessage
from langchain_community.chat_message_histories import SQLChatMessageHistory
from ai.src.data.db import get_db
from sqlalchemy import text 
from sqlalchemy.orm import Session
from ai.src.clients.object.minio_storage import delete_file

from ai.src.clients.object.minio_storage import download_file, get_presigned_url, object_exists
import tempfile



router = APIRouter(prefix="/ai/govflow", tags=["GovFlow"])
log = logging.getLogger(__name__) 
SESSIONS: dict[str, GovFlowAgentService] = {}






def empty_str_to_none(v):
    return None if v == "" else v


UPLOAD_DIR = "uploads/govflow"
os.makedirs(UPLOAD_DIR, exist_ok=True)

@router.post("/initialize")
def initialize_session():
    """Crée une session unique et persistante"""
    session_id = str(uuid.uuid4())
    agent = GovFlowAgentService(session_id=session_id)
    SESSIONS[session_id] = agent
    log.info(f"Session GovFlow initialisée : {session_id}")
    return {"session_id": session_id}


@router.post("/task/{session_id}") 
async def analyze_with_task(
    session_id: str,
    user_query: str = Form(...),
    file: Annotated[
        UploadFile | SkipJsonSchema[None],
        File(description="Document optionnel à analyser"),
        BeforeValidator(empty_str_to_none),
    ] = None,
):
    if session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Session invalide ou expirée. Créez-en une avec /initialize")

    agent = SESSIONS[session_id] 
    try:
        file_path = None
        message_content = user_query  # ce qui sera affiché dans l'historique
        if file:
            
            ext = file.filename.split(".")[-1].lower()
            if ext not in ["pdf","xlsx", "xls", "txt", "docx", "csv"]:
                raise HTTPException(status_code=400, detail="Format non supporté")

            file_path = os.path.join(UPLOAD_DIR, file.filename)
            with open(file_path, "wb") as f:
                f.write(await file.read())
        

        # === Gestion du fichier (s'il est fourni) ===
        # if file and file.filename:
        #     ext = file.filename.split(".")[-1].lower()
        #     if ext not in ["pdf", "xlsx", "xls", "txt", "docx", "csv"]:
        #         raise HTTPException(status_code=400, detail="Format de fichier non supporté")

            

        #     message_content += f"\n\n[Document joint : {file.filename}]"
        print("file_path", file_path)

        # === Exécution de la tâche avec l'agent persistant ===
        result = agent.analyze_document_task(file_path, user_query) if file_path else agent.run_conversation_only(user_query) 
        print("result",result )

        if not result:
            raise HTTPException(status_code=500, detail="Échec de l'analyse")

        analysis_data = result.get("analysis_data") or result  # compatibilité avec les deux formats
        print("bbbbbbbbbbbbbanalysis_data", analysis_data)
        # === Extraction de la réponse naturelle ===
        if isinstance(analysis_data, dict):
            ai_response = analysis_data.get("result") or str(analysis_data)
            task = analysis_data.get("task", "other")
            raw = analysis_data.get("raw")
        else:
            ai_response = str(analysis_data)
            task = "other"
            raw = None
        print("bbbbbbbbbbbbbai_response",ai_response,"task", task, "raw", raw)
        # === Sauvegarde dans l'historique de conversation ===
        # chat_history = agent.chat_history  # Modification: Accéder à l'historique via l'agent conversationnel persistant
        # chat_history.add_user_message(message_content)
        # chat_history.add_ai_message(ai_response)  # on garde tout pour le /history

        # === Réponse finale ===
        return ai_response  

    except HTTPException:
        raise
    except Exception as e:
        log.error(f"Erreur dans /task/{session_id} : {e}")
        raise HTTPException(status_code=500, detail=f"Erreur interne : {str(e)}")

ROLE_MAP = {
    "human": "user",
    "ai": "assistant",
    "system": "system",
}


@router.get("/history/{session_id}", response_model=GovFlowHistoryResponse, response_model_exclude_none=True)
def get_govflow_history( session_id: str, db: Session = Depends(get_db)):
   
    try:
        sql = text(
            "SELECT message FROM govflow_history "
            "WHERE session_id = :sid ORDER BY id DESC "
        )
        rows = db.execute(sql, {"sid": session_id}).fetchall()

        if not rows:
            raise HTTPException(
                status_code=404,
                detail="No history found for this session."
            )

        messages: List[GovFlowMessage] = []

        for (raw_msg,) in rows:
            # 1) le champ "message" est stocké comme JSON string par LangChain
            if isinstance(raw_msg, str):
                try:
                    msg = json.loads(raw_msg)
                except Exception:
                    log.warning(f"[GovFlow history] invalid JSON: {raw_msg[:200]}")
                    continue
            else:
                msg = raw_msg

            msg_type = msg.get("type", "human")
            data = msg.get("data", {}) or {}
            content = data.get("content", "")

            # 2) normaliser le content (list / dict → string)
            if isinstance(content, list):
                parts = []
                for c in content:
                    if isinstance(c, str):
                        parts.append(c)
                    elif isinstance(c, dict):
                        parts.append(c.get("text") or c.get("content") or "")
                content = " ".join(parts)
            elif isinstance(content, dict):
                content = content.get("text") or content.get("content") or str(content)

            role = ROLE_MAP.get(msg_type, "user")

            task = None
            raw_payload = None

            # 3) Si c'est un message assistant, on essaie de parser le dict:
            #    "{'task': 'tax_control_task', 'result': '...', 'raw': {...}}"
            if role == "assistant" and isinstance(content, str):
                maybe_dict = None
                try:
                    # ast.literal_eval supporte les quotes simples, newlines, etc.
                    maybe_dict = ast.literal_eval(content)
                except Exception:
                    # si ça échoue, on laisse content tel quel
                    maybe_dict = None

                if isinstance(maybe_dict, dict) and "task" in maybe_dict:
                    task = maybe_dict.get("task")
                    raw_payload = maybe_dict.get("raw")
                    # pour le front : on affiche seulement le texte lisible
                    content = maybe_dict.get("result") or content

            messages.append(
                GovFlowMessage(
                    role=role,
                    content=str(content),
                    task=task,
                    raw=raw_payload,
                )
            )

        return GovFlowHistoryResponse(session_id=session_id, messages=messages)

    except HTTPException:
        raise
    except Exception as e:
        log.error(f"GovFlow history error: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to fetch GovFlow history: {str(e)}",
        )
@router.delete("/history/{session_id}")
def delete_govflow_history(session_id: str, db: Session = Depends(get_db)):
    """Supprime tout l'historique GovFlow pour une session."""
    try:
        sql = text("""
            DELETE FROM govflow_history
            WHERE session_id = :sid
        """)

        result = db.execute(sql, {"sid": session_id})
        db.commit()

        if result.rowcount == 0:
            raise HTTPException(status_code=404, detail="No history found for this session.")

        # On peut aussi nettoyer la session en RAM
        if session_id in SESSIONS:
            del SESSIONS[session_id]

        return {"session_id": session_id, "deleted": True}

    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        log.error(f"Error deleting govflow history: {e}")
        raise HTTPException(status_code=500, detail="Failed to delete session history")
    


@router.post("/upload-achats/{session_id}", response_class=JSONResponse)
async def upload_multiple_achats(session_id: str, files: List[UploadFile] = File(...)):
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
            if ext not in ["pdf", "xlsx", "xls", "txt", "docx", "csv"]:
                raise HTTPException(
                    status_code=400,
                    detail=f"Format non supporté pour {f.filename}"
                )

            
            file_path = os.path.join(UPLOAD_DIR, f.filename)
            with open(file_path, "wb") as out:
                out.write(await f.read())
            saved_paths.append(file_path)

        # Passer le session_id capturé à l'initialisation de GovFlowAgentService
        agent = GovFlowAgentService(session_id=session_id)

        result = agent.upload_achats_files(saved_paths)
        return JSONResponse(content=result)

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))




@router.get("/fiscal/achats", response_model=List[FiscalAchatResponse])
async def get_all_fiscal_achats(db: Session = Depends(get_db)):
    """
    Récupère tous les achats fiscaux de la base de données.
    """
    try:
        achats = db.query(FiscalAchat).all()  # Récupère tous les enregistrements de la table fiscal_achats
        if not achats:
            raise HTTPException(status_code=404, detail="Aucun achat fiscal trouvé.")
        
        # Return the list of fiscal purchases converted to the response model
        return [FiscalAchatResponse.from_orm(achat) for achat in achats]
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur lors de la récupération des achats fiscaux: {str(e)}")





from ai.src.clients.object.minio_storage import list_objects, get_presigned_url


@router.get("/download-all-achats", response_model=List[str])
async def download_all_achats_files():
    """
    Endpoint pour récupérer tous les fichiers .xlsx dans le dossier 'Fiscal & Accounting/achats/' de MinIO.
    """
    # Définir le préfixe du dossier où les fichiers sont stockés
    prefix = "Fiscal & Accounting/achats/"
    
    try:
        # Liste tous les fichiers sous ce préfixe
        objects = list_objects(prefix)

        # Filtrer les fichiers qui ont l'extension .xlsx
        xlsx_files = [obj for obj in objects if obj.endswith(".xlsx")]

        if not xlsx_files:
            raise HTTPException(status_code=404, detail="Aucun fichier .xlsx trouvé dans le dossier 'Fiscal & Accounting/achats/'")

        # Générer des liens presignés pour chaque fichier .xlsx
        presigned_urls = []
        for file in xlsx_files:
            url = get_presigned_url(file)
            presigned_urls.append(url)

        # Retourner les URL presignées pour le téléchargement
        return JSONResponse(content={"files": presigned_urls})

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur lors de la récupération des fichiers: {str(e)}")


    

# upload multiple achats files
# @router.post("/upload-achats", response_class=JSONResponse)
# async def upload_multiple_achats(files: List[UploadFile] = File(...)):
#     """
#     Upload plusieurs fichiers ACHATS:
#     - extract
#     - classify + normalize (LLM)
#     - save DB achats_normalises
#     - upload original + normalized vers MinIO Fiscal & Accounting/achats
#     """
#     try:
#         saved_paths = []
#         for f in files:
#             ext = f.filename.split(".")[-1].lower()
#             if ext not in ["pdf","xlsx", "xls", "txt", "docx", "csv"]:
#                 raise HTTPException(
#                     status_code=400,
#                     detail=f"Format non supporté pour {f.filename}"
#                 )

#             file_path = os.path.join(UPLOAD_DIR, f.filename)
#             with open(file_path, "wb") as out:
#                 out.write(await f.read())

#             saved_paths.append(file_path)

#         result = agent.upload_achats_files(saved_paths)
#         return JSONResponse(content=result)

#     except HTTPException:
#         raise
#     except Exception as e:
#         raise HTTPException(status_code=500, detail=str(e))





    

    
# @router.post("/task/{session_id}", response_class=PlainTextResponse)   
# async def analyze_with_task(session_id: str, user_query: str = Form(...), file: UploadFile = File(...)):
#     if session_id not in SESSIONS:
#         raise HTTPException(status_code=404, detail="Session invalide ou expirée")

#     agent_wrapper = SESSIONS[session_id]
#     agent = agent_wrapper["agent"]
    
#     try:
#         ext = file.filename.split(".")[-1].lower()
#         if ext not in ["pdf","xlsx", "xls", "txt", "docx", "csv"]:
#             raise HTTPException(status_code=400, detail="Format non supporté")

#         file_path = os.path.join(UPLOAD_DIR, file.filename)
#         with open(file_path, "wb") as f:
#             f.write(await file.read())

#         result = agent.analyze_document_task(file_path, user_query)
#         if not result:
#             raise HTTPException(status_code=500, detail="Analysis task failed.")

#         analysis_data = result.get("analysis_data")

#         #  si analysis_data est un dict → on renvoie juste le texte naturel
#         if isinstance(analysis_data, dict):
#             ai_answer = analysis_data.get("result")
#             if ai_answer:
#                 return ai_answer

#         #  fallback : renvoyer brut si structure inattendue
#         return str(analysis_data)

#     except HTTPException:
#         raise
#     except Exception as e:
#         raise HTTPException(status_code=500, detail=str(e))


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

