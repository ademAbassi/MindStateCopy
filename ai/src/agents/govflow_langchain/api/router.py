"""
FastAPI Router for GovFlow LangChain

API endpoints matching original GovFlow but powered by LangChain agent.
"""
import ast
import json
import logging
import os
import uuid
from typing import Annotated, Optional, List
from pathlib import Path

from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Depends
from fastapi.responses import JSONResponse
from pydantic import BeforeValidator
from pydantic.json_schema import SkipJsonSchema
from sqlalchemy.orm import Session
from sqlalchemy import text, delete

# Import schemas from govflow_langchain
from ai.src.agents.govflow_langchain.api.schemas import (
    TaskResponse, 
    GovFlowHistoryResponse, 
    GovFlowMessage,
    CompanyIUCreate,
    CompanyIUUpdate,
    CompanyIUResponse,
    FiscalAchatResponse
)

# Import database
from ai.src.data.db import get_db

# Import database models (shared with govflow to avoid duplicate table definitions)
from ai.src.agents.govflow.db.models import CompanyIU, FiscalAchat, MinioFileLink

# Import MinIO functions
from ai.src.clients.object.minio_storage import get_presigned_url, delete_file, MINIO_BUCKET
from urllib.parse import urlparse, unquote

# Import agent services
from ai.src.agents.govflow_langchain.services.agent import (
    create_govflow_langchain_agent,
    run_govflow_agent
)

# Import settings for dynamic table name
from ai.src.agents.govflow_langchain.config import settings

# Import file processing from govflow_langchain
from ai.src.agents.govflow_langchain.services.extraction_service import ExtractionService


log = logging.getLogger(__name__)

router = APIRouter(prefix="/ai/govflow-langchain", tags=["GovFlow LangChain"])

# In-memory sessions storage
SESSIONS: dict[str, dict] = {}

# Upload directory
UPLOAD_DIR = "uploads/govflow_langchain"
os.makedirs(UPLOAD_DIR, exist_ok=True)


def empty_str_to_none(v):
    """Helper to convert empty strings to None"""
    return None if v == "" else v


@router.post("/initialize")
def initialize_session():
    """
    Initialize a new GovFlow LangChain session.
    
    Returns:
        dict with session_id
    """
    session_id = str(uuid.uuid4())
    
    # Create agent (create_agent returns executor directly)
    agent_executor = create_govflow_langchain_agent()
    
    # Store in session
    SESSIONS[session_id] = {
        "agent_executor": agent_executor,
        "document_text": None,
        "document_id": None,
        "file_path": None
    }
    
    log.info(f"[SESSION] Initialized new session: {session_id}")
    
    return {"session_id": session_id}


@router.post("/upload-company-iu/")
async def upload_company_iu(file: UploadFile = File(...), db: Session = Depends(get_db)):
    """
    Upload multiple companies from Excel file.
    
    Expected columns: company_name, iu
    """
    try:
        from io import BytesIO
        import pandas as pd
        
        # Read Excel file
        content = await file.read()
        df = pd.read_excel(BytesIO(content))
        
        # Verify columns
        required_cols = {"company_name", "iu"}
        if not required_cols.issubset(df.columns):
            raise HTTPException(
                status_code=400,
                detail="XLSX must contain columns: company_name, iu"
            )
        
        # Build records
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
        
        # Insert to DB
        db.bulk_insert_mappings(CompanyIU, records)
        db.commit()
        
        return {
            "status": "success",
            "uploaded": len(records)
        }
    
    except Exception as e:
        log.error(f"[UPLOAD COMPANY IU] Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/task/{session_id}", response_model=TaskResponse, response_model_exclude_none=True)
async def analyze_with_task(
    session_id: str,
    user_query: str = Form(...),
    user_id: str = Form(None),
    file: Annotated[
        UploadFile | SkipJsonSchema[None],
        File(description="Document optionnel à analyser"),
        BeforeValidator(empty_str_to_none)
    ] = None,
    db: Session = Depends(get_db)
):
    """
    Main endpoint for chatting with GovFlow LangChain agent.
    
    Supports:
    - Text-only queries
    - File uploads with analysis
    - Multi-turn conversations
    
    Args:
        session_id: Session identifier
        user_query: User's question/request
        user_id: Optional user ID
        file: Optional document upload
        db: Database session
    
    Returns:
        TaskResponse with result, task type, and raw data
    """
    log.info(f"[TASK] Session: {session_id}, Query: {user_query[:100]}...")
    
    # Restore session if not in memory
    if session_id not in SESSIONS:
        # Check if session exists in DB
        sql = text(f"SELECT COUNT(*) FROM {settings.CHAT_HISTORY_TABLE} WHERE session_id = :sid")
        result = db.execute(sql, {"sid": session_id}).scalar()
        
        if result and result > 0:
            log.info(f"[TASK] Restoring session {session_id} from database")
            agent_executor = create_govflow_langchain_agent()
            SESSIONS[session_id] = {
                "agent_executor": agent_executor,
                "document_text": None,
                "document_id": None,
                "file_path": None
            }
        else:
            raise HTTPException(
                status_code=404,
                detail="Session not found. Please initialize a new session with /initialize"
            )
    
    session_data = SESSIONS[session_id]
    agent_executor = session_data["agent_executor"]
    
    try:
        file_path = None
        document_text = None
        document_id = None
        
        # Process uploaded file
        if file:
            log.info(f"[TASK] Processing uploaded file: {file.filename}")
            
            ext = file.filename.split(".")[-1].lower()
            if ext not in ["pdf", "xlsx", "xls", "txt", "docx", "csv"]:
                raise HTTPException(status_code=400, detail="Unsupported file format")
            
            # Save file
            os.makedirs(UPLOAD_DIR, exist_ok=True)
            file_path = os.path.join(UPLOAD_DIR, file.filename)
            
            with open(file_path, "wb") as f:
                f.write(await file.read())
            
            # Extract text
            extractor = ExtractionService()
            document_text = extractor.extract_text(file_path)
            
            log.info(f"[TASK] Extracted {len(document_text)} characters from file")
            
            # Store in session for tax control
            session_data["file_path"] = file_path
            session_data["document_text"] = document_text
            # document_id would be set after saving to DB (not implemented yet)
        
        # Run agent
        result = run_govflow_agent(
            agent_executor=agent_executor,
            session_id=session_id,
            user_query=user_query,
            document_text=document_text,
            document_id=document_id,
            file_path=file_path,
            user_id=user_id
        )
        
        # Extract response
        ai_response = result.get("result", "")
        raw = result.get("raw")
        
        # Determine task type from response (if available)
        task = "auto"  # Agent automatically determines task
        
        # Return in same format as original govflow
        return TaskResponse(
            result=ai_response,
            task=task,
            raw=raw
        )
    
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"[TASK] Error: {str(e)}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Internal error: {str(e)}")
    finally:
        # Cleanup uploaded file (MinIO storage would be implemented separately)
        if file_path and os.path.exists(file_path):
            try:
                os.remove(file_path)
                log.info(f"[TASK] Cleaned up file: {file_path}")
            except Exception as e:
                log.warning(f"[TASK] Could not remove file: {e}")


# Role mapping for history display
ROLE_MAP = {
    "human": "user",
    "ai": "assistant",
    "system": "system",
}


@router.get("/history/{session_id}", response_model=GovFlowHistoryResponse, response_model_exclude_none=True)
def get_govflow_history(session_id: str, db: Session = Depends(get_db)):
    """
    Get conversation history for a session.
    
    Args:
        session_id: Session identifier
        db: Database session
    
    Returns:
        GovFlowHistoryResponse with messages
    """
    try:
        sql = text(
            f"SELECT message FROM {settings.CHAT_HISTORY_TABLE} "
            "WHERE session_id = :sid ORDER BY id DESC"
        )
        rows = db.execute(sql, {"sid": session_id}).fetchall()
        
        if not rows:
            raise HTTPException(
                status_code=404,
                detail="No history found for this session."
            )
        
        messages = []
        
        for (raw_msg,) in rows:
            # Parse message (same logic as original govflow)
            if isinstance(raw_msg, str):
                try:
                    msg = json.loads(raw_msg)
                except Exception:
                    log.warning(f"[HISTORY] Invalid JSON: {raw_msg[:200]}")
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
            
            messages.append(GovFlowMessage(
                role=role,
                content=str(content),
                task=None,
                raw=None
            ))
        
        messages = list(reversed(messages))
        
        return GovFlowHistoryResponse(session_id=session_id, messages=messages)
    
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"[HISTORY] Error: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to fetch history: {str(e)}"
        )


@router.delete("/history/{session_id}")
def delete_govflow_history(session_id: str, db: Session = Depends(get_db)):
    """
    Delete conversation history for a session.
    
    Args:
        session_id: Session identifier
        db: Database session
    
    Returns:
        dict with deleted status
    """
    try:
        sql = text(
            f"DELETE FROM {settings.CHAT_HISTORY_TABLE} WHERE session_id = :sid"
        )
        
        result = db.execute(sql, {"sid": session_id})
        db.commit()
        
        if result.rowcount == 0:
            raise HTTPException(status_code=404, detail="No history found for this session.")
        
        # Clean up session from memory
        if session_id in SESSIONS:
            del SESSIONS[session_id]
        
        return {"session_id": session_id, "deleted": True}
    
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        log.error(f"[DELETE] Error: {e}")
        raise HTTPException(status_code=500, detail="Failed to delete session history")


# ---------------------- COMPANY IU CRUD ENDPOINTS ----------------------

@router.post("/company-iu", response_model=CompanyIUResponse, status_code=201)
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
        # Check if IU already exists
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


@router.get("/company-iu", response_model=List[CompanyIUResponse])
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


# ---------------------- UPLOAD ACHATS ENDPOINT ----------------------

@router.post("/upload-achats/", response_class=JSONResponse)
async def upload_multiple_achats(files: List[UploadFile] = File(...), db: Session = Depends(get_db)):
    """
    Upload multiple ACHATS files for fiscal control.
    
    IMPORTANT: Files are validated for company existence before processing.
    If company name from filename is not found in company_iu table,
    the file is REJECTED and NOT stored in MinIO or database.
    
    Args:
        files: List of files to upload
        db: Database session
    
    Returns:
        JSON response with upload status and validation results
    """
    saved_paths = []
    results = []
    
    try:
        # Import necessary services
        from ai.src.agents.govflow_langchain.services.extraction_service import ExtractionService
        from ai.src.agents.govflow.db.db_utils import (
            load_company_iu_mapping, 
            find_closest_company_matches,
            save_raw_document
        )
        from ai.src.agents.govflow.services.cross_table_service import CrossTableService
        
        extractor = ExtractionService()
        tax_service = CrossTableService()
        company_iu_map = load_company_iu_mapping()
        
        for f in files:
            try:
                ext = f.filename.split(".")[-1].lower()
                if ext not in ["pdf", "xlsx", "xls", "txt", "docx", "csv"]:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Format non supporté pour {f.filename}"
                    )
                
                # Save file temporarily
                os.makedirs(UPLOAD_DIR, exist_ok=True)
                file_path = os.path.join(UPLOAD_DIR, f.filename)
                with open(file_path, "wb") as out:
                    out.write(await f.read())
                saved_paths.append(file_path)
                
                # Extract company name from filename
                company_name = tax_service.normalize_company_stem(file_path)
                
                # CRITICAL: Validate company exists in company_iu table
                company_iu = company_iu_map.get(company_name)
                
                if not company_iu:
                    # Find similar companies for helpful error message
                    matches = find_closest_company_matches(company_name, limit=3)
                    
                    if matches:
                        suggestions = " | ".join([
                            f"{m['company_name']} (IU: {m['iu']}, {m['similarity']:.0%})"
                            for m in matches
                        ])
                        error_msg = (
                            f"Company IU not found for '{company_name}'. "
                            f"Did you mean: {suggestions}? "
                            f"→ Rename file to exact company name or add '{company_name}' to company_iu table."
                        )
                    else:
                        error_msg = (
                            f"Company IU not found for '{company_name}'. "
                            f"Add this company to the company_iu table."
                        )
                    
                    # Reject the file - do NOT process further
                    results.append({
                        "file": f.filename,
                        "status": "error",
                        "reason": error_msg
                    })
                    log.warning(f"[UPLOAD ACHATS] Rejected {f.filename}: {error_msg}")
                    continue
                
                # If we reach here, company is valid
                # TODO: Implement full processing (extraction, normalization, MinIO upload, DB save)
                # For now, just acknowledge validation success
                results.append({
                    "file": f.filename,
                    "status": "validated",
                    "company_iu": company_iu,
                    "message": "Company validated. Full processing not yet implemented."
                })
                log.info(f"[UPLOAD ACHATS] Validated {f.filename} for company IU: {company_iu}")
                
            except HTTPException:
                raise
            except Exception as e:
                results.append({
                    "file": f.filename,
                    "status": "error",
                    "reason": str(e)
                })
                log.error(f"[UPLOAD ACHATS] Error processing {f.filename}: {e}")
        
        # Return results
        return JSONResponse(content={
            "status": "completed",
            "processed_count": len(results),
            "results": results
        })
    
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"[UPLOAD ACHATS] Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        # Clean up uploaded files
        for p in saved_paths:
            if os.path.exists(p):
                os.remove(p)
                log.info(f"[INFO] Fichier input supprimé : {p}")


# ---------------------- FISCAL ACHATS ENDPOINTS ----------------------

@router.get("/fiscal/achats", response_model=List[FiscalAchatResponse])
async def get_all_fiscal_achats(db: Session = Depends(get_db)):
    """
    Get all fiscal ACHATS entries.
    
    Returns:
        List of all fiscal achats with MinIO URLs
    """
    try:
        # Join FiscalAchat and MinioFileLink
        achats = db.query(FiscalAchat, MinioFileLink.minio_url.label("minio_url")) \
                   .join(MinioFileLink, FiscalAchat.document_id == MinioFileLink.document_id) \
                   .filter(MinioFileLink.file_type == "achats") \
                   .all()
        
        if not achats:
            raise HTTPException(status_code=404, detail="Aucun achat fiscal trouvé.")
        
        # Map results to response model
        return [FiscalAchatResponse(**achat.__dict__, minio_url=url) for achat, url in achats]
    
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"[FISCAL ACHATS] Error fetching: {e}")
        raise HTTPException(
            status_code=500, 
            detail=f"Erreur lors de la récupération des achats fiscaux: {str(e)}"
        )


@router.delete("/fiscal/achats/{document_id}")
def delete_fiscal_achat(document_id: int, db: Session = Depends(get_db)):
    """
    Delete a fiscal ACHAT entry and its MinIO files.
    
    Args:
        document_id: ID of the document to delete
    
    Returns:
        dict with deletion confirmation
    """
    try:
        # Delete from fiscal_achats table
        stmt = delete(FiscalAchat).where(FiscalAchat.document_id == document_id)
        db.execute(stmt)
        
        # Get MinIO links
        links = db.query(MinioFileLink).filter(
            MinioFileLink.document_id == document_id,
            MinioFileLink.file_type.in_(["achats", "achats_normalized"])
        ).all()
        
        # Delete files from MinIO
        for link in links:
            parsed = urlparse(link.minio_url)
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
    """
    Get download URL for ACHATS file.
    
    Args:
        document_id: ID of the document
    
    Returns:
        Presigned URL for download
    """
    try:
        # Query MinioFileLink
        link = db.query(MinioFileLink).filter(
            MinioFileLink.document_id == document_id,
            MinioFileLink.file_type == "achats"
        ).first()
        
        if not link:
            raise HTTPException(
                status_code=404, 
                detail=f"Aucun fichier achats trouvé pour le document_id {document_id}."
            )
        
        # Generate presigned URL
        presigned_url = get_presigned_url(link.minio_url)
        
        return presigned_url
    
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"[DOWNLOAD ACHATS] Error: {e}")
        raise HTTPException(
            status_code=500, 
            detail=f"Erreur lors de la récupération du fichier: {str(e)}"
        )


# ---------------------- SESSIONS ENDPOINTS ----------------------

@router.get("/sessions")
def get_all_sessions(db: Session = Depends(get_db)):
    """
    Get all chat sessions with preview of first user message.
    
    Returns:
        List of all sessions with metadata
    """
    try:
        # Get all sessions
        sql = text(f"""
            SELECT 
                session_id,
                COUNT(*) AS message_count,
                MAX(id) AS last_id
            FROM {settings.CHAT_HISTORY_TABLE}
            GROUP BY session_id
            ORDER BY last_id DESC
        """)
        rows = db.execute(sql).fetchall()
        
        sessions = []
        
        for row in rows:
            # Get first user message
            first_user_sql = text(f"""
                SELECT message
                FROM {settings.CHAT_HISTORY_TABLE}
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
                "first_user_preview": preview
            })
        
        return {"sessions": sessions}
    
    except Exception as e:
        log.error(f"[SESSIONS] Error: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch sessions")
