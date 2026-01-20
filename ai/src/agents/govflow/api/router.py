import ast
import json
import logging
from math import log
import os
from io import BytesIO
import pandas as pd
from pydantic import BeforeValidator
import uuid
from pydantic.json_schema import SkipJsonSchema
from typing import Annotated, List, Optional
from ai.src.agents.govflow.api.schemas import  FiscalAchatResponse, GovFlowHistoryResponse, GovFlowMessage, TaskResponse, CompanyIUCreate, CompanyIUUpdate, CompanyIUResponse
from fastapi import APIRouter, UploadFile, File,Form, HTTPException, Depends
from fastapi.responses import JSONResponse
from ai.src.agents.govflow.db.models import  CompanyIU, FiscalAchat, MinioFileLink
from ai.src.agents.govflow.services.agent import GovFlowAgentService
from ai.src.data.db import get_db
from sqlalchemy import text 
from sqlalchemy.orm import Session
from ai.src.clients.object.minio_storage import get_presigned_url, object_exists
from ai.src.clients.object.minio_storage import delete_file,  MINIO_BUCKET
from fastapi.responses import RedirectResponse
from sqlalchemy import delete
from urllib.parse import urlparse, unquote
from fastapi.responses import StreamingResponse
import shutil


router = APIRouter(prefix="/govflow", tags=["GovFlow"])
log = logging.getLogger(__name__) 
SESSIONS: dict[str, GovFlowAgentService] = {}

def empty_str_to_none(v):
    return None if v == "" else v



UPLOAD_DIR = "uploads/govflow"
os.makedirs(UPLOAD_DIR, exist_ok=True)

@router.post("/initialize")
def initialize_session():
    session_id = str(uuid.uuid4())
    agent = GovFlowAgentService(session_id=session_id)
    SESSIONS[session_id] = agent
    return {"session_id": session_id}

@router.post("/upload-company-iu/")
async def upload_company_iu(file: UploadFile = File(...)):
    try:
        #  Lire le fichier Excel
        content = await file.read()
        df = pd.read_excel(BytesIO(content))

        # Vérification des colonnes
        required_cols = {"company_name", "iu"}
        if not required_cols.issubset(df.columns):
            raise HTTPException(
                status_code=400,
                detail="XLSX must contain columns: company_name, iu"
            )

        #  Construire les records
        records = []
        for _, row in df.iterrows():
            company = str(row["company_name"]).strip()
            iu = str(row["iu"]).strip()

            if company and iu:
                records.append({
                    "company_name": company,
                    "iu": iu
                })

        if not records:
            raise HTTPException(status_code=400, detail="No valid data found")

        #  Insertion DB (safe)
        with next(get_db()) as db:
            db.bulk_insert_mappings(CompanyIU, records)
            db.commit()

        return {
            "status": "success",
            "uploaded": len(records)
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))




@router.post("/task/{session_id}")
async def analyze_with_task(
    session_id: str,
    user_query: str = Form(...),
    user_id: str = Form(None),  
    file: Annotated[
        UploadFile | SkipJsonSchema[None],
        File(description="Document optionnel à analyser"),
        BeforeValidator(empty_str_to_none)] = None,
    db: Session = Depends(get_db)):
   
    
    # Restore session from DB if not in memory
    if session_id not in SESSIONS:
        sql = text("SELECT COUNT(*) FROM govflow_history WHERE session_id = :sid")
        result = db.execute(sql, {"sid": session_id}).scalar()
        
        if result and result > 0:
            log.info(f"[SESSION RESTORE] Restoring session {session_id} from database")
            agent = GovFlowAgentService(session_id=session_id, user_id=user_id)
            
            # Restore last tax control result from history
            from ai.src.agents.govflow.db.db_utils import restore_last_tax_control_result
            tax_result, company_name, tax_report = restore_last_tax_control_result(session_id)
            if tax_result:
                agent.last_tax_control_result = tax_result
                agent.last_company_name = company_name
                agent.last_tax_control_report = tax_report
                log.info(f"[SESSION RESTORE] Restored tax control result for company: {company_name}")
            
            SESSIONS[session_id] = agent
        else:
            raise HTTPException(
                status_code=401, 
                detail="Token inactif. Veuillez initialiser une nouvelle session avec /initialize"
            )

    agent = SESSIONS[session_id]
    
    if user_id:
        agent.user_id = user_id
        log.info(f"[USER_ID] Updated user_id={user_id} for session {session_id}")
    
    # Handle file upload
    file_path = None
    if file:
        ext = file.filename.split(".")[-1].lower()
        if ext not in ["pdf", "xlsx", "xls", "txt", "docx", "csv"]:
            raise HTTPException(status_code=400, detail="Format non supporté")
        os.makedirs(UPLOAD_DIR, exist_ok=True)
        # Fix: clean double extensions like .xlsx.xlsx -> .xlsx
        clean_filename = file.filename
        if clean_filename.lower().endswith('.xlsx.xlsx'):
            clean_filename = clean_filename[:-5] 
        elif clean_filename.lower().endswith('.xls.xls'):
            clean_filename = clean_filename[:-4]
        file_path = os.path.join(UPLOAD_DIR, clean_filename)
        with open(file_path, "wb") as f:
            f.write(await file.read())


    async def event_generator():
        """Async generator that yields SSE events"""
        try:
            if not file_path:
                # Conversation only - stream from LLM
                for event in agent.run_conversation_only_stream(user_query):
                    yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"
            else:
                # File upload - use STREAMING analysis
                for event in agent.analyze_document_task_stream(file_path, user_query):
                    yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"
        except Exception as e:
            log.error(f"[STREAM ERROR] {e}")
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)}, ensure_ascii=False)}\n\n"
        finally:
            
            achats_dir = "ai/src/agents/govflow/data/achats"
            if os.path.exists(achats_dir):
                try:
                    shutil.rmtree(achats_dir)
                    log.info(f"[CLEANUP] Deleted achats folder: {achats_dir}")
                except Exception as e:
                    log.warning(f"[CLEANUP] Failed to delete achats folder: {e}")

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no"
        }
    )


# ORIGINAL JSON ENDPOINT (non-streaming) - DISABLED
# @router.post("/task/{session_id}", response_model=TaskResponse, response_model_exclude_none=True)
# async def analyze_with_task(
#     session_id: str,
#     user_query: str = Form(...),
#     user_id: str = Form(None),  
#     file: Annotated[
#         UploadFile | SkipJsonSchema[None],
#         File(description="Document optionnel à analyser"),
#         BeforeValidator(empty_str_to_none)] = None,
#     db: Session = Depends(get_db)):
#     
#     if session_id not in SESSIONS:
#         sql = text("SELECT COUNT(*) FROM govflow_history WHERE session_id = :sid")
#         result = db.execute(sql, {"sid": session_id}).scalar()
#         if result and result > 0:
#             agent = GovFlowAgentService(session_id=session_id, user_id=user_id)
#             SESSIONS[session_id] = agent
#         else:
#             raise HTTPException(status_code=401, detail="Token inactif")
#
#     agent = SESSIONS[session_id]
#     if user_id:
#         agent.user_id = user_id
#     
#     file_path = None
#     if file:
#         ext = file.filename.split(".")[-1].lower()
#         if ext not in ["pdf","xlsx", "xls", "txt", "docx", "csv"]:
#             raise HTTPException(status_code=400, detail="Format non supporté")
#         os.makedirs(UPLOAD_DIR, exist_ok=True)
#         file_path = os.path.join(UPLOAD_DIR, file.filename)
#         with open(file_path, "wb") as f:
#             f.write(await file.read())
#     
#     result = agent.analyze_document_task(file_path, user_query) if file_path else agent.run_conversation_only(user_query)
#     analysis_data = result.get("analysis_data") or result
#     if isinstance(analysis_data, dict):
#         ai_response = analysis_data.get("result") or str(analysis_data)
#         task = analysis_data.get("task", "other")
#         raw = analysis_data.get("raw")
#     else:
#         ai_response = str(analysis_data)
#         task = "other"
#         raw = None
#     if task not in ["tax_control_task", "company_confirmation"]:
#         raw = None
#     return TaskResponse(result=ai_response, task=task, raw=raw)



ROLE_MAP = {
    "human": "user",
    "ai": "assistant",
    "system": "system",
}
@router.get("/sessions")
def get_all_sessions(db: Session = Depends(get_db)):
    try:
        #  récupérer toutes les sessions
        sql = text("""
            SELECT 
                session_id,
                COUNT(*) AS message_count,
                MAX(id) AS last_id
            FROM govflow_history
            GROUP BY session_id
            ORDER BY last_id DESC
        """)
        rows = db.execute(sql).fetchall()

        sessions = []

        for row in rows:
            #  récupérer le PREMIER message USER (human)
            first_user_sql = text("""
                SELECT message
                FROM govflow_history
                WHERE session_id = :sid
                  AND message::jsonb ->> 'type' = 'human'
                ORDER BY id ASC
                LIMIT 1
            """)
            msg_row = db.execute(first_user_sql, {"sid": row.session_id}).fetchone()

            preview = "..."

            if msg_row and msg_row.message:
                try:
                    msg = json.loads(msg_row.message)
                    content = msg.get("data", {}).get("content", "")

                    # normalisation
                    if isinstance(content, list):
                        parts = []
                        for c in content:
                            if isinstance(c, str):
                                parts.append(c)
                            elif isinstance(c, dict):
                                parts.append(c.get("text") or c.get("content") or "")
                        content = " ".join(parts)

                    if isinstance(content, dict):
                        content = content.get("text") or content.get("content") or ""

                    if isinstance(content, str):
                        preview = " ".join(content.split()[:4])

                except Exception as e:
                    log.warning(f"Preview parse error: {e}")

            sessions.append({
                "session_id": row.session_id,
                "message_count": row.message_count,
                "first_user_preview": preview or "..."
            })

        return sessions

    except Exception as e:
        log.error(f"Error fetching sessions: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to fetch sessions: {str(e)}"
        )


@router.get("/session/{user_id}")
def get_sessions_by_user_id(user_id: str, db: Session = Depends(get_db)):
    """
    Get all sessions for a specific user_id with created_at timestamps.
    
    Args:
        user_id: UUID of the user (path parameter)
        db: Database session
        
    Returns:
        List of sessions with session_id, message_count, first_user_preview, and created_at
    """
    try:
        # Query sessions filtered by user_id
        sql = text("""
            SELECT 
                session_id,
                COUNT(*) AS message_count,
                MAX(id) AS last_id,
                MIN(created_at) AS created_at
            FROM govflow_history
            WHERE user_id = :user_id
            GROUP BY session_id
            ORDER BY last_id DESC
        """)
        rows = db.execute(sql, {"user_id": user_id}).fetchall()

        if not rows:
            return []  # Return empty array if no sessions found

        sessions = []

        for row in rows:
            # Get the FIRST user message (human) for preview
            first_user_sql = text("""
                SELECT message
                FROM govflow_history
                WHERE session_id = :sid
                  AND message::jsonb ->> 'type' = 'human'
                ORDER BY id ASC
                LIMIT 1
            """)
            msg_row = db.execute(first_user_sql, {"sid": row.session_id}).fetchone()

            preview = "..."

            if msg_row and msg_row.message:
                try:
                    msg = json.loads(msg_row.message)
                    content = msg.get("data", {}).get("content", "")

                    # Normalize content
                    if isinstance(content, list):
                        parts = []
                        for c in content:
                            if isinstance(c, str):
                                parts.append(c)
                            elif isinstance(c, dict):
                                parts.append(c.get("text") or c.get("content") or "")
                        content = " ".join(parts)

                    if isinstance(content, dict):
                        content = content.get("text") or content.get("content") or ""

                    if isinstance(content, str):
                        preview = " ".join(content.split()[:4])

                except Exception as e:
                    log.warning(f"Preview parse error: {e}")

            sessions.append({
                "session_id": row.session_id,
                "message_count": row.message_count,
                "first_user_preview": preview or "...",
                "created_at": row.created_at.isoformat() if row.created_at else None
            })

        return sessions

    except Exception as e:
        log.error(f"Error fetching sessions for user_id {user_id}: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to fetch sessions: {str(e)}"
        )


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

            if role == "assistant" and isinstance(content, str):
                maybe_dict = None
                try:
                    # Try to parse as JSON first (for escaped JSON strings like "{\"task\": ...}")
                    maybe_dict = json.loads(content)
                except Exception:
                    try:
                        # Fallback to ast.literal_eval for Python dict strings
                        maybe_dict = ast.literal_eval(content)
                    except Exception:
                        # If both fail, leave content as is
                        maybe_dict = None

                if isinstance(maybe_dict, dict) and "task" in maybe_dict:
                    task = maybe_dict.get("task")
                    raw_payload = maybe_dict.get("raw")
                    # pour le front : on affiche seulement le texte lisible
                    content = maybe_dict.get("result") or content
                    
                    # Only include raw field for specific tasks
                    if task not in ["tax_control_task", "company_confirmation"]:
                        raw_payload = None

            messages.append(
                GovFlowMessage(
                    role=role,
                    content=str(content),
                    task=task,
                    raw=raw_payload,
                )
            )
        messages = list(reversed(messages))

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
    


@router.post("/upload-achats/", response_class=JSONResponse)
async def upload_multiple_achats(
    files: List[UploadFile] = File(...),
    company_iu: Optional[str] = Form(None)
):
    """
    Upload multiple ACHATS files for fiscal control.
    
    Args:
        files: List of files to upload
        company_iu: (Optional) Company IU (8-digit number). If provided, uses this IU 
                    directly instead of extracting company name from filename.
    
    Returns:
        JSON response with upload results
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

            
            # S'assurer que le dossier existe (peut avoir été nettoyé après un contrôle fiscal)
            os.makedirs(UPLOAD_DIR, exist_ok=True)
            file_path = os.path.join(UPLOAD_DIR, f.filename)
            with open(file_path, "wb") as out:
                out.write(await f.read())
            saved_paths.append(file_path)

        # Passer le session_id capturé à l'initialisation de GovFlowAgentService
        agent = GovFlowAgentService()

        # Pass company_iu to agent if provided
        result = agent.upload_achats_files(saved_paths, company_iu=company_iu)
        return JSONResponse(content=result)

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        # Suppression des fichiers input locaux après traitement
        for p in saved_paths:
            if os.path.exists(p):
                os.remove(p)
                print(f"[INFO] Fichier input supprimé : {p}")


@router.post("/upload-ventes/", response_class=JSONResponse)
async def upload_multiple_ventes(
    files: List[UploadFile] = File(...),
    company_iu: Optional[str] = Form(None)
):
    """
    Upload multiple VENTES files for fiscal control.
    
    Args:
        files: List of files to upload
        company_iu: (Optional) Company IU (8-digit number). If provided, uses this IU 
                    directly instead of extracting company name from filename.
    
    Returns:
        JSON response with upload results
    """
    saved_paths = []
    try:
        for f in files:
            ext = f.filename.split(".")[-1].lower()
            if ext not in ["pdf", "xlsx", "xls", "txt", "docx", "csv"]:
                raise HTTPException(
                    status_code=400,
                    detail=f"Format non supporté pour {f.filename}"
                )

            # S'assurer que le dossier existe
            os.makedirs(UPLOAD_DIR, exist_ok=True)
            file_path = os.path.join(UPLOAD_DIR, f.filename)
            with open(file_path, "wb") as out:
                out.write(await f.read())
            saved_paths.append(file_path)

        # Initialize agent
        agent = GovFlowAgentService()

        # Pass company_iu to agent if provided
        result = agent.upload_ventes_files(saved_paths, company_iu=company_iu)
        return JSONResponse(content=result)

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        # Suppression des fichiers input locaux après traitement
        for p in saved_paths:
            if os.path.exists(p):
                os.remove(p)
                print(f"[INFO] Fichier input supprimé : {p}")


# @router.post("/upload-achats/{session_id}", response_class=JSONResponse)
# async def upload_multiple_achats(session_id: str, files: List[UploadFile] = File(...)):
    
#     try:
#         saved_paths = []
#         for f in files:
#             ext = f.filename.split(".")[-1].lower()
#             if ext not in ["pdf", "xlsx", "xls", "txt", "docx", "csv"]:
#                 raise HTTPException(
#                     status_code=400,
#                     detail=f"Format non supporté pour {f.filename}"
#                 )

            
#             file_path = os.path.join(UPLOAD_DIR, f.filename)
#             with open(file_path, "wb") as out:
#                 out.write(await f.read())
#             saved_paths.append(file_path)

#         # Passer le session_id capturé à l'initialisation de GovFlowAgentService
#         agent = GovFlowAgentService(session_id=session_id)

#         result = agent.upload_achats_files(saved_paths)
#         return JSONResponse(content=result)

#     except HTTPException:
#         raise
#     except Exception as e:
#         raise HTTPException(status_code=500, detail=str(e))
#     finally:
#         # Suppression des fichiers input locaux après traitement
#         for p in saved_paths:
#             if os.path.exists(p):
#                 os.remove(p)
#                 print(f"[INFO] Fichier input supprimé : {p}")





@router.get("/fiscal/achats")
async def get_all_fiscal_achats(db: Session = Depends(get_db)):
    """
    Get all fiscal ACHATS file metadata grouped by document.
    
    Returns one entry per document with:
    - document_id
    - original_url (achats file)
    - normalized_url (achats_normalized file)
    - company_name (from company_iu table)
    - iu (company identifier)
    - created_at
    """
    try:
        # Query all achats links
        achats_links = db.query(MinioFileLink) \
                         .filter(MinioFileLink.file_type.in_(["achats", "achats_normalized"])) \
                         .order_by(MinioFileLink.document_id, MinioFileLink.file_type) \
                         .all()
        
        if not achats_links:
            return []
        
        # Group by document_id
        grouped = {}
        for link in achats_links:
            doc_id = link.document_id
            
            if doc_id not in grouped:
                grouped[doc_id] = {
                    "document_id": doc_id,
                    "original_url": None,
                    "normalized_url": None,
                    "iu": link.iu,
                    "created_at": link.created_at.isoformat() if link.created_at else None
                }
            
            # Assign URLs based on file_type
            if link.file_type == "achats":
                grouped[doc_id]["original_url"] = link.minio_url
            elif link.file_type == "achats_normalized":
                grouped[doc_id]["normalized_url"] = link.minio_url
        
        # Enrich with company_name from company_iu table
        result = []
        for doc_data in grouped.values():
            iu = doc_data["iu"]
            company_name = None
            
            if iu:
                # Query company_iu table for company_name
                company = db.query(CompanyIU).filter(CompanyIU.iu == iu).first()
                if company:
                    company_name = company.company_name
            
            result.append({
                "document_id": doc_data["document_id"],
                "original_url": doc_data["original_url"],
                "normalized_url": doc_data["normalized_url"],
                "company_name": company_name,
                "iu": iu,
                "created_at": doc_data["created_at"]
            })
        
        return result
    
    except Exception as e:
        log.error(f"[FISCAL ACHATS] Error: {e}")
        raise HTTPException(status_code=500, detail=f"Erreur lors de la récupération: {str(e)}")



@router.delete("/fiscal/achats/{document_id}")
def delete_fiscal_achat(document_id: int, db: Session = Depends(get_db)):
    """
    Delete a fiscal ACHAT entry and all related data (CASCADE DELETE).
    
    Deletes from (in order to respect foreign key constraints):
    1. fiscal_achats
    2. fiscal_ventes
    3. fiscal_cross_mensuel
    4. fiscal_is_mensuel
    5. fiscal_is_annuel
    6. minio_file_links (ALL types, with MinIO file cleanup)
    7. document_analysis
    8. documents (parent table - last)
    
    Args:
        document_id: ID of the document to delete
    
    Returns:
        dict with deletion confirmation
    """
    try:
        # Import models
        from ai.src.agents.govflow.db.models import (
            Document, DocumentAnalysis, FiscalVente, 
            FiscalCrossMensuel, FiscalISMensuel, FiscalISAnnuel
        )
        
        # 1. Delete from fiscal_achats table
        stmt_achats = delete(FiscalAchat).where(FiscalAchat.document_id == document_id)
        db.execute(stmt_achats)
        
        # 2. Delete from fiscal_ventes table (if any)
        stmt_ventes = delete(FiscalVente).where(FiscalVente.document_id == document_id)
        db.execute(stmt_ventes)
        
        # 3. Delete from fiscal_cross_mensuel table (if any)
        stmt_cross = delete(FiscalCrossMensuel).where(FiscalCrossMensuel.document_id == document_id)
        db.execute(stmt_cross)
        
        # 4. Delete from fiscal_is_mensuel table (if any)
        stmt_is_m = delete(FiscalISMensuel).where(FiscalISMensuel.document_id == document_id)
        db.execute(stmt_is_m)
        
        # 5. Delete from fiscal_is_annuel table (if any)
        stmt_is_a = delete(FiscalISAnnuel).where(FiscalISAnnuel.document_id == document_id)
        db.execute(stmt_is_a)
        
        # 6. Get ALL MinIO links for this document (not just achats)
        links = db.query(MinioFileLink).filter(
            MinioFileLink.document_id == document_id
        ).all()
        
        # 7. Delete files from MinIO storage
        for link in links:
            try:
                parsed = urlparse(link.minio_url)
                object_name = unquote(parsed.path.lstrip(f'/{MINIO_BUCKET}/'))
                delete_file(object_name)
                log.info(f"Deleted MinIO file: {object_name}")
            except Exception as e:
                log.warning(f"Failed to delete MinIO file {link.minio_url}: {e}")
        
        # 8. Delete ALL MinIO links from DB (all file types for this document)
        stmt_links = delete(MinioFileLink).where(
            MinioFileLink.document_id == document_id
        )
        db.execute(stmt_links)
        
        # 9. Delete from document_analysis table
        stmt_analysis = delete(DocumentAnalysis).where(DocumentAnalysis.document_id == document_id)
        db.execute(stmt_analysis)
        
        # 10. Delete from documents table (parent table - MUST BE LAST)
        stmt_doc = delete(Document).where(Document.id == document_id)
        db.execute(stmt_doc)
        
        db.commit()
        
        return {
            "deleted": True,
            "document_id": document_id
        }
    
    except Exception as e:
        db.rollback()
        log.error(f"Error deleting fiscal achat {document_id}: {e}")
        raise HTTPException(status_code=500, detail=str(e))




@router.get("/fiscal_ventes")
async def get_all_fiscal_ventes(db: Session = Depends(get_db)):
    
    try:
        from ai.src.agents.govflow.db.models import FiscalVente
        
        # Query all ventes links
        ventes_links = db.query(MinioFileLink) \
                         .filter(MinioFileLink.file_type.in_(["ventes", "ventes_normalized"])) \
                         .order_by(MinioFileLink.document_id, MinioFileLink.file_type) \
                         .all()
        
        if not ventes_links:
            return []
        
        # Group by document_id
        grouped = {}
        for link in ventes_links:
            doc_id = link.document_id
            
            if doc_id not in grouped:
                grouped[doc_id] = {
                    "document_id": doc_id,
                    "original_url": None,
                    "normalized_url": None,
                    "iu": link.iu,
                    "created_at": link.created_at.isoformat() if link.created_at else None
                }
            
            # Assign URLs based on file_type
            if link.file_type == "ventes":
                grouped[doc_id]["original_url"] = link.minio_url
            elif link.file_type == "ventes_normalized":
                grouped[doc_id]["normalized_url"] = link.minio_url
        
        # Enrich with company_name from company_iu table
        result = []
        for doc_data in grouped.values():
            iu = doc_data["iu"]
            company_name = None
            
            if iu:
                # Query company_iu table for company_name
                company = db.query(CompanyIU).filter(CompanyIU.iu == iu).first()
                if company:
                    company_name = company.company_name
            
            result.append({
                "document_id": doc_data["document_id"],
                "original_url": doc_data["original_url"],
                "normalized_url": doc_data["normalized_url"],
                "company_name": company_name,
                "iu": iu,
                "created_at": doc_data["created_at"]
            })
        
        return result
    
    except Exception as e:
        log.error(f"[FISCAL VENTES] Error: {e}")
        raise HTTPException(status_code=500, detail=f"Erreur lors de la récupération: {str(e)}")


@router.delete("/fiscal_ventes/{document_id}")
def delete_fiscal_ventes(document_id: int, db: Session = Depends(get_db)):
    
    try:
        from ai.src.agents.govflow.db.models import Document, DocumentAnalysis, FiscalVente, FiscalCrossMensuel, FiscalISMensuel, FiscalISAnnuel
        
        # 1. Delete from fiscal_ventes table
        stmt = delete(FiscalVente).where(FiscalVente.document_id == document_id)
        result_ventes = db.execute(stmt)
        
        # 2. Delete from fiscal_cross_mensuel table
        stmt_cross = delete(FiscalCrossMensuel).where(FiscalCrossMensuel.document_id == document_id)
        db.execute(stmt_cross)
        
        # 3. Delete from fiscal_is_mensuel table
        stmt_is_m = delete(FiscalISMensuel).where(FiscalISMensuel.document_id == document_id)
        db.execute(stmt_is_m)
        
        # 4. Delete from fiscal_is_annuel table
        stmt_is_a = delete(FiscalISAnnuel).where(FiscalISAnnuel.document_id == document_id)
        db.execute(stmt_is_a)
        
        # 5. Get ALL MinIO links for this document
        links = db.query(MinioFileLink).filter(
            MinioFileLink.document_id == document_id
        ).all()
        
        # 6. Delete files from MinIO storage
        for link in links:
            try:
                parsed = urlparse(link.minio_url)
                object_name = unquote(parsed.path.lstrip(f'/{MINIO_BUCKET}/'))
                delete_file(object_name)
                log.info(f"Deleted MinIO file: {object_name}")
            except Exception as e:
                log.warning(f"Failed to delete MinIO file {link.minio_url}: {e}")
        
        # 7. Delete ALL MinIO links from DB (all types for this document)
        stmt_links = delete(MinioFileLink).where(
            MinioFileLink.document_id == document_id
        )
        result_links = db.execute(stmt_links)
        
        # 8. Delete from document_analysis table
        stmt_analysis = delete(DocumentAnalysis).where(DocumentAnalysis.document_id == document_id)
        result_analysis = db.execute(stmt_analysis)
        
        # 9. Delete from documents table (parent table)
        stmt_doc = delete(Document).where(Document.id == document_id)
        result_doc = db.execute(stmt_doc)
        
        db.commit()
        
        return {
            "deleted": True,
            "document_id": document_id
        }
    
    except Exception as e:
        db.rollback()
        log.error(f"Error deleting fiscal ventes {document_id}: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/download-achats/{document_id}")
async def download_achats(document_id: int, db: Session = Depends(get_db)):
    """
    Get download URLs for ACHATS files (original + normalized).
    
    Args:
        document_id: ID of the document
    
    Returns:
        JSON with both original and normalized presigned URLs
    """
    try:
        # Query MinioFileLink for both original and normalized
        links = db.query(MinioFileLink).filter(
            MinioFileLink.document_id == document_id,
            MinioFileLink.file_type.in_(["achats", "achats_normalized"])
        ).all()
        
        if not links:
            raise HTTPException(
                status_code=404, 
                detail=f"Aucun fichier achats trouvé pour le document_id {document_id}."
            )
        
        # Separate original and normalized URLs directly from database
        original_url = None
        normalized_url = None
        
        for link in links:
            if link.file_type == "achats":
                original_url = link.minio_url
            elif link.file_type == "achats_normalized":
                normalized_url = link.minio_url
        
        if not original_url:
            raise HTTPException(
                status_code=404,
                detail=f"Fichier achats original introuvable pour document_id {document_id}."
            )
        
        return {
            "document_id": document_id,
            "original_url": original_url,
            "normalized_url": normalized_url
        }
    
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"[DOWNLOAD ACHATS] Error: {e}")
        raise HTTPException(
            status_code=500, 
            detail=f"Erreur lors de la récupération du fichier: {str(e)}"
        )




  
@router.get("/download/{file_type}/{filename:path}")
async def download_fiscal_file(file_type: str, filename: str):
    """
    Download a fiscal document from MinIO.
    Generates a fresh presigned URL on each request to avoid expiration issues.
    
    Args:
        file_type: Type of file:
            - achats: Original purchase files
            - achats_normalized: Normalized purchase files  
            - ventes: Original sales files
            - ventes_normalized: Normalized sales files
            - cross_table: Cross-reference table files
            - is_mensuel: Monthly IS files
            - is_annuel: Annual IS files
        filename: Original filename to download
    
    Returns:
        RedirectResponse to a fresh presigned URL (valid for 1 hour)
    """
    try:
        # Map file_type to MinIO folder path
        type_to_folder = {
            "achats": "achats",
            "achats_normalized": "achats",
            "ventes": "ventes", 
            "ventes_normalized": "ventes",
            "cross_table": "cross_table",
            "is_mensuel": "is_mensuel",
            "is_annuel": "is_annuel",
        }
        
        folder = type_to_folder.get(file_type)
        if not folder:
            raise HTTPException(status_code=400, detail=f"Invalid file type: {file_type}")
        
        # Build object path
        object_name = f"Fiscal & Accounting/{folder}/{filename}"
        
        # Check if file exists in MinIO
        if not object_exists(object_name, MINIO_BUCKET):
            log.warning(f"[DOWNLOAD] File not found in MinIO: {object_name}")
            raise HTTPException(status_code=404, detail=f"File not found: {filename}")
        
        # Generate fresh presigned URL (valid for 1 hour)
        download_url = get_presigned_url(
            object_name=object_name,
            expires=3600,
            bucket_name=MINIO_BUCKET
        )
        
        log.info(f"[DOWNLOAD] Generated presigned URL for: {file_type}/{filename}")
        
        # Redirect to presigned URL
        return RedirectResponse(url=download_url)
        
    except HTTPException:
        raise
    except Exception as e:
        log.exception(f"[DOWNLOAD] Failed to generate download URL: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# ---------------------- COMPANY IU CRUD ENDPOINTS ----------------------

@router.post("/company-iu/", response_model=CompanyIUResponse, status_code=201)
async def create_company_iu(company: CompanyIUCreate, db: Session = Depends(get_db)):
    """
    Create a new company IU entry.
    
    Args:
        company: CompanyIUCreate schema with company_name and iu
        db: Database session
        
    Returns:
        CompanyIUResponse: Created company with id and created_at
    """
    try:
        # Check if IU already exists (since it's unique)
        existing = db.query(CompanyIU).filter(CompanyIU.iu == company.iu).first()
        if existing:
            raise HTTPException(
                status_code=400, 
                detail=f"Une entreprise avec l'IU '{company.iu}' existe déjà."
            )
        
        # Create new company
        new_company = CompanyIU(
            company_name=company.company_name.strip(),
            iu=company.iu.strip()
        )
        
        db.add(new_company)
        db.commit()
        db.refresh(new_company)
        
        return new_company
    
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        log.error(f"Error creating company IU: {e}")
        raise HTTPException(
            status_code=500, 
            detail=f"Erreur lors de la création de l'entreprise: {str(e)}"
        )


@router.patch("/company-iu/{company_id}", response_model=CompanyIUResponse)
async def update_company_iu(
    company_id: int, 
    company_update: CompanyIUUpdate, 
    db: Session = Depends(get_db)
):
    """
    Update an existing company IU entry.
    
    Args:
        company_id: ID of the company to update
        company_update: CompanyIUUpdate schema with optional fields
        db: Database session
        
    Returns:
        CompanyIUResponse: Updated company
    """
    try:
        # Find the company
        company = db.query(CompanyIU).filter(CompanyIU.id == company_id).first()
        if not company:
            raise HTTPException(
                status_code=404, 
                detail=f"Entreprise avec l'ID {company_id} introuvable."
            )
        
        # Check if trying to update IU to an existing one
        if company_update.iu:
            existing = db.query(CompanyIU).filter(
                CompanyIU.iu == company_update.iu.strip(),
                CompanyIU.id != company_id
            ).first()
            if existing:
                raise HTTPException(
                    status_code=400,
                    detail=f"Une autre entreprise avec l'IU '{company_update.iu}' existe déjà."
                )
        
        # Update fields if provided
        if company_update.company_name is not None:
            company.company_name = company_update.company_name.strip()
        if company_update.iu is not None:
            company.iu = company_update.iu.strip()
        
        db.commit()
        db.refresh(company)
        
        return company
    
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        log.error(f"Error updating company IU {company_id}: {e}")
        raise HTTPException(
            status_code=500, 
            detail=f"Erreur lors de la mise à jour de l'entreprise: {str(e)}"
        )


@router.delete("/company-iu/{company_id}")
async def delete_company_iu(company_id: int, db: Session = Depends(get_db)):
    """
    Delete a company IU entry.
    
    Args:
        company_id: ID of the company to delete
        db: Database session
        
    Returns:
        dict: Confirmation of deletion
    """
    try:
        # Find the company
        company = db.query(CompanyIU).filter(CompanyIU.id == company_id).first()
        if not company:
            raise HTTPException(
                status_code=404, 
                detail=f"Entreprise avec l'ID {company_id} introuvable."
            )
        
        # Store company info for response
        deleted_company = {
            "id": company.id,
            "company_name": company.company_name,
            "iu": company.iu
        }
        
        # Delete the company
        db.delete(company)
        db.commit()
        
        return {
            "deleted": True,
            "company": deleted_company,
            "message": f"Entreprise '{deleted_company['company_name']}' supprimée avec succès."
        }
    
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        log.error(f"Error deleting company IU {company_id}: {e}")
        raise HTTPException(
            status_code=500, 
            detail=f"Erreur lors de la suppression de l'entreprise: {str(e)}"
        )


@router.get("/company-iu/", response_model=List[CompanyIUResponse])
async def get_all_company_iu(db: Session = Depends(get_db)):
    """
    Get all company IU entries.
    
    Args:
        db: Database session
        
    Returns:
        List[CompanyIUResponse]: List of all companies
    """
    try:
        companies = db.query(CompanyIU).order_by(CompanyIU.id.asc()).all()
        return companies
    
    except Exception as e:
        log.error(f"Error fetching company IU list: {e}")
        raise HTTPException(
            status_code=500, 
            detail=f"Erreur lors de la récupération des entreprises: {str(e)}"
        )


@router.get("/company-iu/{company_id}", response_model=CompanyIUResponse)
async def get_company_iu(company_id: int, db: Session = Depends(get_db)):
    """
    Get a specific company IU entry by ID.
    
    Args:
        company_id: ID of the company to retrieve
        db: Database session
        
    Returns:
        CompanyIUResponse: Company details
    """
    try:
        company = db.query(CompanyIU).filter(CompanyIU.id == company_id).first()
        if not company:
            raise HTTPException(
                status_code=404, 
                detail=f"Entreprise avec l'ID {company_id} introuvable."
            )
        
        return company
    
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"Error fetching company IU {company_id}: {e}")
        raise HTTPException(
            status_code=500, 
            detail=f"Erreur lors de la récupération de l'entreprise: {str(e)}"
        )
