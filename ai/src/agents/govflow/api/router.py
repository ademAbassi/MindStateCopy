import ast
import json
import logging
from math import log
import os
from typing import List

from ai.src.agents.govflow.api.schemas import  GovFlowHistoryResponse, GovFlowMessage
from ai.src.agents.govflow.api.schemas import GovFlowHistoryResponse
from fastapi import APIRouter, UploadFile, File,Form, HTTPException, Depends
from fastapi.responses import JSONResponse, PlainTextResponse
from ai.src.agents.govflow.db.models import DocumentAnalysis
from ai.src.agents.govflow.services.agent import GovFlowAgentService
from ai.src.agents.govflow.db.db_utils import get_document, get_analysis, get_all_documents, save_analysis, save_analysis_task
from langchain_core.messages import HumanMessage, AIMessage
from langchain_community.chat_message_histories import SQLChatMessageHistory
from ai.src.data.db import engine
from typing import List, Dict, Any
from ai.src.data.db import get_db
from sqlalchemy import text 
from sqlalchemy.orm import Session

router = APIRouter(prefix="/ai/govflow", tags=["GovFlow"])
log = logging.getLogger(__name__) 

UPLOAD_DIR = "uploads/govflow"
os.makedirs(UPLOAD_DIR, exist_ok=True)

# Initialisation de l'agent GovFlow
agent = GovFlowAgentService()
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
            "WHERE session_id = :sid ORDER BY id ASC"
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
# @router.get("/history/{session_id}")
# async def get_history(session_id: str) -> Dict[str, Any]:
#     """
#     Retourne l'historique de conversation pour un session_id donné.
#     Les messages viennent de la table SQL utilisée par SQLChatMessageHistory
#     (table_name = 'govflow_history').
#     """
#     try:
#         history = SQLChatMessageHistory(
#             session_id=session_id,
#             connection=engine,
#             table_name="govflow_history",
#         )

#         messages_serialized: List[Dict[str, Any]] = []

#         for msg in history.messages:
#             # map LangChain → rôle simple
#             if isinstance(msg, HumanMessage):
#                 role = "user"
#             elif isinstance(msg, AIMessage):
#                 role = "assistant"
#             else:
#                 role = "system"

#             messages_serialized.append(
#                 {
#                     "role": role,
#                     "content": msg.content,          # ce que tu as stocké (texte ou str(dict))
#                     "metadata": msg.additional_kwargs or {},
#                 }
#             )

#         return {
#             "session_id": session_id,
#             "messages": messages_serialized,
#         }

#     except Exception as e:
#         raise HTTPException(status_code=500, detail=str(e))


# upload multiple achats files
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
            if ext not in ["pdf","xlsx", "xls", "txt", "docx", "csv"]:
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

        #  si analysis_data est un dict → on renvoie juste le texte naturel
        if isinstance(analysis_data, dict):
            ai_answer = analysis_data.get("result")
            if ai_answer:
                return ai_answer

        #  fallback : renvoyer brut si structure inattendue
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

