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

router = APIRouter(prefix="/govflow-langchain", tags=["GovFlow LangChain"])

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
            
            # Validate extraction succeeded
            if not document_text or len(document_text.strip()) == 0:
                log.error(f"[TASK] Extraction failed or returned empty text for {file.filename}")
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"Could not extract text from '{file.filename}'. "
                        f"The file may be corrupted, password-protected, or in an unsupported format. "
                        f"Please verify the file and try again."
                    )
                )
            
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
        
        # ============================================================
        # AUTONOMOUS STORAGE: Save after agent completes
        # Uses govflow-langchain's OWN functions (no govflow imports)
        # ============================================================
        if file_path and document_text:
            try:
                log.info(f"[STORAGE] Auto-saving document after agent tasks")
                
                # Import from OWN govflow-langchain db_utils
                from ai.src.agents.govflow_langchain.db.db_utils import (
                    save_raw_document, 
                    save_analysis, 
                    save_minio_file_link
                )
                from ai.src.agents.govflow_langchain.services.file_service import GovflowFileService
                
                # 1. Clean text (remove NUL characters that PostgreSQL can't handle)
                clean_text = document_text.replace('\x00', '') if document_text else ""
                
                # 2. Save raw document
                document_id = save_raw_document(file_path, clean_text)
                session_data["document_id"] = document_id
                log.info(f"[STORAGE] ✓ Document saved (ID: {document_id})")
                
                # 2. Extract classification from agent's tool results
                classification = None
                dept = "Other"
                
                raw_result = result.get("raw", {})
                if isinstance(raw_result, dict) and "messages" in raw_result:
                    # Search through agent messages for tool responses
                    for msg in raw_result.get("messages", []):
                        if hasattr(msg, "content") and isinstance(msg.content, str):
                            try:
                                parsed_content = json.loads(msg.content)
                                if "classification" in parsed_content:
                                    classification = parsed_content["classification"]
                                    dept = classification.get("relevant_department", "Other")
                                    log.info(f"[STORAGE] ✓ Found classification from agent: {dept}")
                                    break
                            except:
                                continue
                
                # If no classification found, use default
                if not classification:
                    log.warning(f"[STORAGE] No classification in agent results, using defaults")
                    classification = {
                        "type_document": "document",
                        "author": "",
                        "relevant_department": "Other"
                    }
                    dept = "Other"
                
                # 3. Upload to MinIO
                file_service = GovflowFileService()
                minio_result = file_service.upload_to_storage(file_path, department=dept)
                log.info(f"[STORAGE] ✓ Uploaded to MinIO: {dept}/")
                
                # 4. Save MinIO link
                save_minio_file_link(document_id, "original", minio_result["file_url"])
                
                # 5. Save metadata
                analysis_payload = {
                    "type_document": classification.get("type_document", "document"),
                    "auteur": classification.get("author", ""),
                    "service_concerne": dept,
                    "resume": None,
                }
                save_analysis(document_id, analysis_payload)
                log.info(f"[STORAGE] ✓ All metadata saved")
                
            except Exception as storage_error:
                log.error(f"[STORAGE] Error: {storage_error}")
                import traceback
                traceback.print_exc()
        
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
async def upload_multiple_achats(
    files: List[UploadFile] = File(...),
    company_iu: Optional[str] = Form(None),
    db: Session = Depends(get_db)
):
    """
    Upload multiple ACHATS files for fiscal control.
    
    NEW: Now accepts optional company_iu parameter to avoid renaming files!
    
    Args:
        files: List of files to upload
        company_iu: (Optional) Company IU . If provided, uses this IU 
                    directly instead of extracting company name from filename.
        db: Database session
    
    Returns:
        JSON response with upload status and validation results
    
    Examples:
        - With IU: Upload any filename + provide company_iu=59704477
        - Without IU: Filename must contain exact company name (old behavior)
    """
    saved_paths = []
    results = []
    
    try:
        # Import necessary services
        from ai.src.agents.govflow_langchain.services.extraction_service import ExtractionService
        from ai.src.agents.govflow.db.db_utils import (
            load_company_iu_mapping, 
            find_closest_company_matches,
            save_raw_document,
            get_company_name_by_iu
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
                
                # ============================================================
                # NEW LOGIC: Use provided IU or extract from filename
                # ============================================================
                final_company_iu = None
                matched_company = None
                
                if company_iu:
                    # Case 1: IU provided directly by user
                    company_name_from_iu = get_company_name_by_iu(company_iu)
                    
                    if not company_name_from_iu:
                        results.append({
                            "file": f.filename,
                            "status": "error",
                            "reason": f"Invalid company_iu: {company_iu} not found in database"
                        })
                        log.warning(f"[UPLOAD ACHATS] Rejected {f.filename}: Invalid IU {company_iu}")
                        continue
                    
                    final_company_iu = company_iu
                    matched_company = company_name_from_iu
                    log.info(f"[UPLOAD ACHATS] Using provided IU: {company_iu} ({matched_company})")
                
                else:
                    # Case 2: Extract company name from filename (old behavior)
                    temp_path = os.path.join(UPLOAD_DIR, f.filename)
                    company_name = tax_service.normalize_company_stem(temp_path)
                    final_company_iu = company_iu_map.get(company_name)
                    matched_company = None
                    
                    # If exact match found, get company name
                    if final_company_iu:
                        matched_company = get_company_name_by_iu(final_company_iu)
                        log.info(f"[EXACT MATCH] Found company: {matched_company} (IU: {final_company_iu})")
                    
                    # FUZZY MATCHING FALLBACK
                    if not final_company_iu:
                        matches = find_closest_company_matches(company_name, limit=3)
                        
                        if matches and matches[0]["similarity"] >= 0.70:
                            # Auto-use best match if similarity ≥ 70%
                            final_company_iu = matches[0]["iu"]
                            matched_company = matches[0]["company_name"]
                            log.info(f"[FUZZY MATCH] Using {matched_company} (IU: {final_company_iu}) "
                                     f"for '{company_name}' (similarity: {matches[0]['similarity']:.0%})")
                        else:
                            # REJECT FILE: Company not found
                            if matches:
                                suggestions = " | ".join([
                                    f"{m['company_name']} (IU: {m['iu']}, {m['similarity']:.0%})"
                                    for m in matches
                                ])
                                error_msg = (
                                    f"Company IU not found for '{company_name}'. "
                                    f"Did you mean: {suggestions}? "
                                    f"→ Provide company_iu parameter OR rename file to exact company name."
                                )
                            else:
                                error_msg = (
                                    f"Company IU not found for '{company_name}'. "
                                    f"→ Provide company_iu parameter OR add company to database."
                                )
                            
                            results.append({
                                "file": f.filename,
                                "status": "error",
                                "reason": error_msg
                            })
                            log.warning(f"[UPLOAD ACHATS] Rejected {f.filename}: {error_msg}")
                            continue  # Skip this file entirely
                
                # Company is valid - NOW save file to disk
                os.makedirs(UPLOAD_DIR, exist_ok=True)
                file_path = os.path.join(UPLOAD_DIR, f.filename)
                with open(file_path, "wb") as out:
                    out.write(await f.read())
                saved_paths.append(file_path)
                
                # Full processing: extraction, normalization, MinIO upload, DB save
                try:
                    # 1. Extract text
                    extracted = extractor.extract_text(file_path)
                    raw_text = json.dumps(extracted, ensure_ascii=False) if isinstance(extracted, dict) else str(extracted)
                    
                    # 2. Save to raw_documents table
                    from ai.src.agents.govflow.db.db_utils import save_raw_document, save_analysis, save_minio_file_link
                    document_id = save_raw_document(file_path, raw_text)
                    
                    # 3. Classification
                    from ai.src.agents.govflow.prompts import Prompt
                    from ai.src.agents.govflow.services.llm_service import llm_service
                    from ai.src.agents.govflow.services.classification_utils import get_sampled_content_for_classification
                    
                    sampled_content = get_sampled_content_for_classification(file_path, raw_text, max_rows=5)
                    cls_prompt = Prompt.classify_document(sampled_content)
                    classification = llm_service.call_llm_json(cls_prompt)
                    dept = classification.get("relevant_department", "Fiscal & Accounting")
                    
                    # 4. Normalization (header-only for Excel)
                    file_type, df_norm = None, None
                    if file_path.lower().endswith(('.xlsx', '.xls')):
                        from ai.src.agents.govflow.services.header_normalization import normalize_header_only
                        file_type, df_norm = normalize_header_only(file_path, raw_text)
                    else:
                        file_type, df_norm = tax_service.llm_detect_and_normalize(raw_text)
                    
                    if file_type != "achats" or df_norm is None or df_norm.empty:
                        results.append({
                            "file": f.filename,
                            "document_id": document_id,
                            "status": "error",
                            "reason": f"File type detected as '{file_type}', not achats"
                        })
                        continue
                    
                    # 5. Save to fiscal_achats table
                    from ai.src.agents.govflow.db.db_utils import save_achats_normalises
                    save_achats_normalises(document_id, df_norm)
                    
                    # 6. Create normalized Excel file
                    base, _ = os.path.splitext(file_path)
                    normalized_path = f"{base}__normalized_achats.xlsx"
                    df_norm.to_excel(normalized_path, index=False)
                    
                    # 7. Upload to MinIO
                    from ai.src.agents.govflow.services.file_service import GovflowFileService
                    file_service = GovflowFileService()
                    achats_folder = "Fiscal & Accounting/achats"
                    
                    up_orig = file_service.upload_to_storage(file_path, department=achats_folder)
                    up_norm = file_service.upload_to_storage(normalized_path, department=achats_folder)
                    
                    # 8. Save MinIO links to database
                    save_minio_file_link(document_id, "achats", up_orig["file_url"], iu=final_company_iu)
                    save_minio_file_link(document_id, "achats_normalized", up_norm["file_url"], iu=final_company_iu)
                    
                    # 9. Save analysis metadata
                    analysis_payload = {
                        "type_document": classification.get("type_document"),
                        "auteur": classification.get("author"),
                        "service_concerne": dept,
                        "resume": None,
                    }
                    save_analysis(document_id, analysis_payload)
                    
                    # 10. Clean up normalized file
                    if os.path.exists(normalized_path):
                        os.remove(normalized_path)
                    
                    results.append({
                        "file": f.filename,
                        "document_id": document_id,
                        "status": "uploaded",
                        "company_iu": final_company_iu,
                        "company_name": matched_company,
                        "row_count": len(df_norm)
                    })
                    log.info(f"[UPLOAD ACHATS] Successfully processed {f.filename} (document_id: {document_id})")
                    
                except Exception as proc_error:
                    results.append({
                        "file": f.filename,
                        "status": "error",
                        "reason": f"Processing failed: {str(proc_error)}"
                    })
                    log.error(f"[UPLOAD ACHATS] Processing error for {f.filename}: {proc_error}")

                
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
        log.error(f"[FISCAL ACHATS] Error fetching metadata: {e}")
        raise HTTPException(
            status_code=500, 
            detail=f"Erreur lors de la récupération des métadonnées: {str(e)}"
        )


@router.delete("/fiscal/achats/{document_id}")
def delete_fiscal_achat(document_id: int, db: Session = Depends(get_db)):
    """
    Delete a fiscal ACHAT entry and all related data (CASCADE DELETE).
    
    Deletes from:
    - fiscal_achats
    - minio_file_links (with MinIO file cleanup)
    - document_analysis
    - documents
    
    Args:
        document_id: ID of the document to delete
    
    Returns:
        dict with deletion confirmation
    """
    try:
        # Import models
        from ai.src.agents.govflow.db.models import Document, DocumentAnalysis
        
        # 1. Delete from fiscal_achats table
        stmt = delete(FiscalAchat).where(FiscalAchat.document_id == document_id)
        result_achats = db.execute(stmt)
        
        # 2. Get MinIO links
        links = db.query(MinioFileLink).filter(
            MinioFileLink.document_id == document_id,
            MinioFileLink.file_type.in_(["achats", "achats_normalized"])
        ).all()
        
        # 3. Delete files from MinIO storage
        for link in links:
            try:
                parsed = urlparse(link.minio_url)
                object_name = unquote(parsed.path.lstrip(f'/{MINIO_BUCKET}/'))
                delete_file(object_name)
                log.info(f"Deleted MinIO file: {object_name}")
            except Exception as e:
                log.warning(f"Failed to delete MinIO file {link.minio_url}: {e}")
        
        # 4. Delete MinIO links from DB
        stmt_links = delete(MinioFileLink).where(
            MinioFileLink.document_id == document_id,
            MinioFileLink.file_type.in_(["achats", "achats_normalized"])
        )
        result_links = db.execute(stmt_links)
        
        # 5. Delete from document_analysis table
        stmt_analysis = delete(DocumentAnalysis).where(DocumentAnalysis.document_id == document_id)
        result_analysis = db.execute(stmt_analysis)
        
        # 6. Delete from documents table (parent table)
        stmt_doc = delete(Document).where(Document.id == document_id)
        result_doc = db.execute(stmt_doc)
        
        db.commit()
        
        return {
            "deleted": True,
            "document_id": document_id
            
        }
    
    except Exception as e:
        db.rollback()
        log.error(f"Error deleting fiscal achat {document_id}: {e}")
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
