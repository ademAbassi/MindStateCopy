"""
Tax Control Tool for GovFlow LangChain

Executes fiscal control by comparing VENTES (sales) vs ACHATS (purchases).

This is a refactored version using LangChain, but delegates complex business logic
to existing services for feature parity.
"""
import json
import os
from typing import Optional
from pathlib import Path
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

# Import existing services
from ai.src.agents.govflow_langchain.services.cross_table_service import CrossTableService
from ai.src.agents.govflow_langchain.services.llm_service import llm_service
from ai.src.agents.govflow_langchain.prompts import Prompt
from ai.src.agents.govflow_langchain.db.db_utils import (
    get_ventes_minio_url_for_document,
    get_iu_for_document,
    load_ventes_from_db
)
from ai.src.clients.object.minio_storage import download_file, list_objects


# ---------------------- HELPER FUNCTIONS ----------------------

def recreate_ventes_file_from_db(document_id: int, output_path: str) -> bool:
    """
    Helper: Recrée un fichier Excel VENTES depuis les données en base de données.
    This is a file operation, not a DB operation, so it lives here.
    
    Args:
        document_id: ID du document
        output_path: Chemin où sauvegarder le fichier Excel
        
    Returns:
        True si le fichier a été créé avec succès, False sinon
    """
    df = load_ventes_from_db(document_id)
    
    if df is None or df.empty:
        return False
    
    try:
        # Créer le fichier Excel
        df.to_excel(output_path, index=False)
        return True
    except Exception as e:
        print(f"[ERROR] Failed to create Excel file: {e}")
        return False


class TaxControlInput(BaseModel):
    """Input schema for tax control"""
    company_iu: str = Field(
        description="IU (identifiant unique) of the company for tax control - 8 digit number"
    )
    session_id: Optional[str] = Field(
        default=None,
        description="Session ID - tool will auto-detect latest VENTES file from this session"
    )
    ventes_file_path: Optional[str] = Field(
        default=None,
        description="Path to VENTES (sales) file if already uploaded locally (optional if session_id provided)"
    )
    document_id: Optional[int] = Field(
        default=None,
        description="Document ID if file is stored in database/MinIO (optional if session_id provided)"
    )


def execute_tax_control(
    company_iu: str,
    session_id: Optional[str] = None,
    ventes_file_path: Optional[str] = None,
    document_id: Optional[int] = None
) -> str:
    """
    Execute fiscal control by comparing VENTES (sales) against ACHATS (purchases).
    
    This tool performs:
    1. Loads VENTES file (sales data) from the uploaded file or database
    2. Retrieves all ACHATS files (purchases) from MinIO storage
    3. Cross-checks sales vs purchases for the given company IU
    4. Detects tax discrepancies, missing declarations, and compliance issues
    5. Generates a detailed control report
    
    Args:
        company_iu: Company's unique identifier (8-digit number)
        session_id: Session ID to auto-detect latest VENTES file (recommended)
        ventes_file_path: Path to sales file (if uploaded)
        document_id: Document ID for database/MinIO retrieval
    
    Returns:
        JSON string with tax control results and natural language explanation
    """
    print(f"[TAX CONTROL TOOL] Starting tax control for IU: {company_iu}")
    
    try:
        # Initialize services
        cross_service = CrossTableService()
        
        # Step 1: Auto-detect latest VENTES file for this company
        if not document_id and not ventes_file_path:
            print(f"[TAX CONTROL TOOL] Auto-detecting latest VENTES file for IU: {company_iu}")
            
            from ai.src.agents.govflow_langchain.db.db_utils import get_db
            from ai.src.agents.govflow.db.models import MinioFileLink
            
            with next(get_db()) as db:
                # Find latest VENTES file for this company IU
                ventes_link = db.query(MinioFileLink).filter(
                    MinioFileLink.iu == company_iu,
                    MinioFileLink.file_type == "ventes"
                ).order_by(MinioFileLink.created_at.desc()).first()
                
                if ventes_link:
                    document_id = ventes_link.document_id
                    print(f"[TAX CONTROL TOOL] ✓ Auto-detected VENTES file: document_id={document_id}")
                else:
                    print(f"[TAX CONTROL TOOL] ⚠ No VENTES file found for IU {company_iu}, will check local file...")
        
        # Step 2: Ensure we have VENTES file
        if not ventes_file_path or not os.path.exists(ventes_file_path):
            if document_id:
                print(f"[TAX CONTROL TOOL] VENTES file not found locally, attempting to restore from MinIO/DB for doc_id: {document_id}")
                
                # Try to restore from MinIO
                minio_url = get_ventes_minio_url_for_document(document_id)
                
                if minio_url:
                    # Download from MinIO
                    from ai.src.agents.govflow_langchain.services.file_service import GovflowFileService
                    file_service = GovflowFileService()
                    
                    bucket_part = f"/{file_service.bucket}/"
                    if bucket_part in minio_url:
                        object_name = minio_url.split(bucket_part, 1)[1]
                        if "?" in object_name:
                            object_name = object_name.split("?")[0]
                        
                        import urllib.parse
                        object_name = urllib.parse.unquote(object_name)
                        
                        download_dir = "uploads/govflow"
                        Path(download_dir).mkdir(parents=True, exist_ok=True)
                        
                        original_filename = os.path.basename(object_name)
                        local_path = os.path.join(download_dir, original_filename)
                        
                        download_file(object_name, local_path, file_service.bucket)
                        
                        if os.path.exists(local_path):
                            ventes_file_path = local_path
                            print(f"[TAX CONTROL TOOL] VENTES file restored from MinIO: {local_path}")
                
                # Fallback: Restore from DB
                if not ventes_file_path or not os.path.exists(ventes_file_path):
                
                    
                    download_dir = "uploads/govflow"
                    Path(download_dir).mkdir(parents=True, exist_ok=True)
                    restored_file_path = os.path.join(download_dir, f"VENTES_restored_{document_id}.xlsx")
                    
                    success = recreate_ventes_file_from_db(document_id, restored_file_path)
                    
                    if success and os.path.exists(restored_file_path):
                        ventes_file_path = restored_file_path
                        print(f"[TAX CONTROL TOOL] VENTES file recreated from DB: {restored_file_path}")
        
        if not ventes_file_path or not os.path.exists(ventes_file_path):
            return json.dumps({
                "status": "error",
                "reason": "VENTES_FILE_NOT_FOUND",
                "message": "Could not find or restore VENTES file. Please upload the sales file again."
            }, ensure_ascii=False)
        
        # Step 2: Prepare ACHATS directory
        achats_dir = "ai/src/agents/govflow/data/achats"
        
        # Sync ACHATS from MinIO if needed
        prefix = "Fiscal & Accounting/achats/"
        objects = list_objects(prefix=prefix)
        
        if not objects:
            return json.dumps({
                "status": "error",
                "reason": "ACHATS_NOT_FOUND",
                "message": "No ACHATS files found in MinIO. Please upload purchase files from other companies first."
            }, ensure_ascii=False)
        
        # Download ACHATS files
        Path(achats_dir).mkdir(parents=True, exist_ok=True)
        
        for obj in objects:
            object_name = obj["object_name"]
            local_file = os.path.join(achats_dir, os.path.basename(object_name))
            
            if not os.path.exists(local_file):
                download_file(object_name, local_file)
        
        print(f"[TAX CONTROL TOOL] Downloaded {len(objects)} ACHATS files")
        
        # Step 3: Execute tax control using CrossTableService
        print(f"[TAX CONTROL TOOL] Executing cross-check: VENTES={ventes_file_path}, ACHATS_DIR={achats_dir}, IU={company_iu}")
        
        result = cross_service.cross_ventes_vs_achats(
            ventes_path=ventes_file_path,
            achats_dir=achats_dir,
            seller_iu=company_iu
        )
        
        print(f"[TAX CONTROL TOOL] Cross-check completed: {result.get('status')}")
        
        # Step 4: Generate natural language explanation
        if result.get("status") == "success":
            # Use existing prompt to interpret results
            explain_prompt = Prompt.interpret_tax_control(
                user_query="Explain tax control results",
                tax_raw=result,
                previous_context=[]
            )
            
            explanation = llm_service.call_llm(explain_prompt)
            
            return json.dumps({
                "status": "success",
                "explanation": explanation,
                "raw": result
            }, ensure_ascii=False)
        else:
            # Error case
            return json.dumps(result, ensure_ascii=False)
    
    except Exception as e:
        print(f"[TAX CONTROL TOOL] Error: {str(e)}")
        import traceback
        traceback.print_exc()
        
        return json.dumps({
            "status": "error",
            "reason": "EXECUTION_FAILED",
            "message": f"Tax control execution failed: {str(e)}"
        }, ensure_ascii=False)


# Create the LangChain tool
tax_control_tool = StructuredTool.from_function(
    name="execute_tax_control",
    description=(
        "Execute fiscal/tax control by comparing VENTES (sales) against ACHATS (purchases) "
        "for a specific company. This performs a comprehensive cross-check to detect tax discrepancies, "
        "missing declarations, and compliance issues. "
        "REQUIRES company IU (8-digit number). "
        "Use ONLY when user explicitly asks for tax control, fiscal control, contrôle fiscal, "
        "or wants to verify tax compliance."
    ),
    func=execute_tax_control,
    args_schema=TaxControlInput,
    return_direct=False
)
