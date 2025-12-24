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
from typing import Annotated, List
from ai.src.agents.govflow.api.schemas import  FiscalAchatResponse, GovFlowHistoryResponse, GovFlowMessage, TaskResponse, CompanyIUCreate, CompanyIUUpdate, CompanyIUResponse
from fastapi import APIRouter, UploadFile, File,Form, HTTPException, Depends
from fastapi.responses import JSONResponse
from ai.src.agents.govflow.db.models import  CompanyIU, FiscalAchat, MinioFileLink
from ai.src.agents.govflow.services.agent import GovFlowAgentService
from ai.src.data.db import get_db
from sqlalchemy import text 
from sqlalchemy.orm import Session
from ai.src.clients.object.minio_storage import get_presigned_url
from ai.src.clients.object.minio_storage import delete_file,  MINIO_BUCKET
from sqlalchemy import delete
from urllib.parse import urlparse, unquote


router = APIRouter(prefix="/ai/govflow", tags=["GovFlow"])
log = logging.getLogger(__name__) 
SESSIONS: dict[str, GovFlowAgentService] = {}

def empty_str_to_none(v):
    return None if v == "" else v



UPLOAD_DIR = "uploads/govflow"
os.makedirs(UPLOAD_DIR, exist_ok=True)

@router.post("/initialize")
def initialize_session():
    
    session_id = str(uuid.uuid4())
    # agent = GovFlowAgentService()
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
@router.post("/task/{session_id}", response_model=TaskResponse)
async def analyze_with_task(
    session_id: str,
    user_query: str = Form(...),
    user_id: str = Form(None),  
    file: Annotated[
        UploadFile | SkipJsonSchema[None],
        File(description="Document optionnel à analyser"),
        BeforeValidator(empty_str_to_none)] = None,
    db: Session = Depends(get_db)):
    
    # CRITICAL FIX: Restaurer la session depuis la DB si elle n'existe pas en mémoire
    if session_id not in SESSIONS:
        # Vérifier si la session existe dans l'historique DB
        sql = text("SELECT COUNT(*) FROM govflow_history WHERE session_id = :sid")
        result = db.execute(sql, {"sid": session_id}).scalar()
        
        if result and result > 0:
            # Session existe en DB, la recréer en mémoire
            log.info(f"[SESSION RESTORE] Restoring session {session_id} from database")
            agent = GovFlowAgentService(session_id=session_id, user_id=user_id)  #  Pass user_id
            SESSIONS[session_id] = agent
        else:
            # Aucune session trouvée ni en mémoire ni en DB
            raise HTTPException(
                status_code=401, 
                detail="Token inactif. Veuillez initialiser une nouvelle session avec /initialize"
            )

    agent = SESSIONS[session_id]
    
    #  Update user_id if provided and agent exists
    if user_id:
        agent.user_id = user_id
        log.info(f"[USER_ID] Updated user_id={user_id} for session {session_id}") 
    try:
        file_path = None
        message_content = user_query  
        if file:
            
            ext = file.filename.split(".")[-1].lower()
            if ext not in ["pdf","xlsx", "xls", "txt", "docx", "csv"]:
                raise HTTPException(status_code=400, detail="Format non supporté")

            # S'assurer que le dossier existe (peut avoir été nettoyé après un contrôle fiscal)
            os.makedirs(UPLOAD_DIR, exist_ok=True)
            file_path = os.path.join(UPLOAD_DIR, file.filename)
            with open(file_path, "wb") as f:
                f.write(await file.read())
        
        
        #  Exécution de la tâche avec l'agent persistant 
        result = agent.analyze_document_task(file_path, user_query) if file_path else agent.run_conversation_only(user_query) 
        print("result",result )

        if not result:
            raise HTTPException(status_code=500, detail="Échec de l'analyse")

        analysis_data = result.get("analysis_data") or result  # compatibilité avec les deux formats
        
        #  Extraction de la réponse naturelle 
        if isinstance(analysis_data, dict):
            ai_response = analysis_data.get("result") or str(analysis_data)
            task = analysis_data.get("task", "other")
            raw = analysis_data.get("raw")
            
        else:
            ai_response = str(analysis_data)
            task = "other"
            raw = None
        
        #  Réponse finale 
        if task == "tax_control_task":
            # CRITICAL FIX: Vérifier si raw contient des fichiers avant de les retourner
            # Si erreur (NO_COMPANY_MATCH, EMPTY_COMPANY_TABLE, etc.), raw ne contient pas de fichiers
            if raw and isinstance(raw, dict) and raw.get("global_file"):
                # Tax control réussi → retourner avec fichiers
                return TaskResponse(
                    result=ai_response,
                    files={
                        "global_file": raw.get("global_file"),
                        "is_mensuel": raw.get("is_mensuel"),
                        "is_annuel": raw.get("is_annuel"),
                    }
                )
            else:
                # Tax control échoué (table vide, pas de match, etc.) → réponse simple
                return TaskResponse(result=ai_response)
                
            # return result  # Return full result including URLs for tax_control_task
        else:
                return TaskResponse( result=ai_response )

    except HTTPException:
        raise
    except Exception as e:
        log.error(f"Erreur dans /task/{session_id} : {e}")
        raise HTTPException(status_code=500, detail=f"Erreur interne : {str(e)}")
    finally:
        # Suppression du fichier input local après traitement (réussite ou échec)
        # Note: Le fichier peut déjà avoir été supprimé par le cleanup automatique
        if file_path:
            try:
                if os.path.exists(file_path):
                    os.remove(file_path)
                    print(f"[INFO] Fichier input supprimé : {file_path}")
            except (FileNotFoundError, OSError) as e:
                # Le dossier/fichier a déjà été supprimé par le cleanup automatique
                print(f"[INFO] Fichier déjà supprimé par le cleanup automatique : {file_path}")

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


@router.get("/history/{session_id}/debug")
def get_govflow_history_debug(session_id: str, db: Session = Depends(get_db)):
    
    try:
        sql = text("""
            SELECT 
                id,
                session_id,
                user_id,
                created_at,
                message
            FROM govflow_history 
            WHERE session_id = :sid 
            ORDER BY created_at ASC
        """)
        rows = db.execute(sql, {"sid": session_id}).fetchall()
        
        if not rows:
            raise HTTPException(
                status_code=404,
                detail="No history found for this session."
            )
        
        messages = []
        
        for row in rows:
            # Parse the message JSON
            raw_msg = row.message
            if isinstance(raw_msg, str):
                try:
                    msg = json.loads(raw_msg)
                except Exception:
                    log.warning(f"[Debug] Invalid JSON: {raw_msg[:100]}")
                    continue
            else:
                msg = raw_msg
            
            msg_type = msg.get("type", "human")
            data = msg.get("data", {}) or {}
            content = data.get("content", "")
            
            # Normalize content 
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
            
            # Parse AI responses for task info
            if role == "assistant" and isinstance(content, str):
                maybe_dict = None
                try:
                    maybe_dict = ast.literal_eval(content)
                except Exception:
                    maybe_dict = None
                
                if isinstance(maybe_dict, dict) and "task" in maybe_dict:
                    task = maybe_dict.get("task")
                    raw_payload = maybe_dict.get("raw")
                    content = maybe_dict.get("result") or content
            
            #  Add user_id and created_at to each message
            messages.append({
                "id": row.id,
                "role": role,
                "content": str(content),
                "task": task,
                "raw": raw_payload,
                "user_id": row.user_id,  # Added
                "created_at": row.created_at.isoformat() if row.created_at else None  # ✨ Added
            })
        
        return {
            "session_id": session_id,
            "messages": messages
        }
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"Debug history error: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to fetch debug history: {str(e)}"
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
async def upload_multiple_achats(files: List[UploadFile] = File(...)):
    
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

        result = agent.upload_achats_files(saved_paths)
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





@router.get("/fiscal/achats", response_model=List[FiscalAchatResponse])
async def get_all_fiscal_achats(db: Session = Depends(get_db)):
    
    try:
        # Jointure entre FiscalAchat et MinioFileLink sur document_id, filtré par file_type="achats"
        achats = db.query(FiscalAchat, MinioFileLink.minio_url.label("minio_url")) \
                   .join(MinioFileLink, FiscalAchat.document_id == MinioFileLink.document_id) \
                   .filter(MinioFileLink.file_type == "achats") \
                   .all()
        
        if not achats:
            raise HTTPException(status_code=404, detail="Aucun achat fiscal trouvé.")
        
        # Mapper les résultats (tuples) vers le modèle de réponse
        return [FiscalAchatResponse(**achat.__dict__, minio_url=url) for achat, url in achats]
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur lors de la récupération des achats fiscaux: {str(e)}")



@router.delete("/fiscal/achats/{document_id}")
def delete_fiscal_achat(document_id: int, db: Session = Depends(get_db)):
    try:
        # Delete from fiscal_achats table
        stmt = delete(FiscalAchat).where(FiscalAchat.document_id == document_id)
        db.execute(stmt)
        
        # Get MinIO links
        links = db.query(MinioFileLink).filter(
            MinioFileLink.document_id == document_id,
            MinioFileLink.file_type.in_(["achats", "achats_normalized"])
        ).all()
        
        
        for link in links:
            # Parse minio_url to extract object_name
            parsed = urlparse(link.minio_url)
            # Extract path after /bucket/
            object_name = unquote(parsed.path.lstrip(f'/{MINIO_BUCKET}/'))
            delete_file(object_name)
        
        # Delete MinIO links from DB
        stmt_links = delete(MinioFileLink).where(
            MinioFileLink.document_id == document_id,
            MinioFileLink.file_type.in_(["achats", "achats_normalized"])
        )
        db.execute(stmt_links)
        
        db.commit()
        return {"deleted": True, "document_id": document_id}
    
    except Exception as e:
        db.rollback()
        log.error(f"Error deleting fiscal achat {document_id}: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/download-achats/{document_id}")
async def download_achats(document_id: int, db: Session = Depends(get_db)):
    try:
        # Query MinioFileLink for the given document_id and file_type="achats"
        link = db.query(MinioFileLink).filter(
            MinioFileLink.document_id == document_id,
            MinioFileLink.file_type == "achats"
        ).first()
        
        if not link:
            raise HTTPException(status_code=404, detail=f"Aucun fichier achats trouvé pour le document_id {document_id}.")
        
        # Generate presigned URL for download (assuming minio_url is the object key)
        presigned_url = get_presigned_url(link.minio_url)
        
        # Return the presigned URL in JSON
        return presigned_url
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur lors de la récupération du fichier: {str(e)}")




  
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
