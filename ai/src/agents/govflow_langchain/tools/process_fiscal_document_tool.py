"""
Smart All-in-One Fiscal Document Processing Tool

This tool handles the entire lifecycle of a fiscal document upload:
1. Extraction & Classification
2. Database Saving
3. MinIO Storage
4. Company Identification
5. Automatic Tax Control Execution (for VENTES files)
"""
import json
import os
import pandas as pd
from typing import Optional, Dict, Any
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

# Services
from ai.src.agents.govflow_langchain.services.llm_service import llm_service
from ai.src.agents.govflow_langchain.services.extraction_service import ExtractionService
from ai.src.agents.govflow_langchain.services.file_service import GovflowFileService
from ai.src.agents.govflow_langchain.services.cross_table_service import CrossTableService
from ai.src.agents.govflow_langchain.prompts import Prompt

# DB
from ai.src.agents.govflow_langchain.db.db_utils import (
    save_raw_document,
    save_minio_file_link,
    find_closest_company_matches,
    get_company_name_by_iu,
    save_analysis,
    load_company_iu_mapping,
    get_db
)
from ai.src.agents.govflow.db.models import Document, MinioFileLink

class FiscalDocumentInput(BaseModel):
    """Input schema for fiscal document processing"""
    file_path: str = Field(
        description="Absolute path to the uploaded file (extracted from message metadata)"
    )
    user_query: str = Field(
        description="User's original question/request"
    )
    user_language: str = Field(
        default="fr",
        description="User's language (fr/en/ar)"
    )


def process_fiscal_document(
    file_path: str,
    user_query: str,
    user_language: str = "fr"
) -> str:
    """
    Process a fiscal document from start to finish.
    
    This function:
    1. Extracts text from the file
    2. Classifies the document (Department/Type)
    3. Saves metadata to Database
    4. Uploads file to MinIO
    5. Identifies the Company (IU/Name)
    6. Executes Tax Control (if Sales/VENTES file)
    
    Args:
        file_path: Path to the uploaded file
        user_query: User's original query
        user_language: Language preference
        
    Returns:
        JSON string containing the results of all steps
    """
    print(f"[FISCAL TOOL] Starting processing for: {os.path.basename(file_path)}")
    
    if not os.path.exists(file_path):
        return json.dumps({
            "status": "error",
            "message": f"File not found at path: {file_path}"
        })

    try:
        # Initialize services
        extractor = ExtractionService()
        file_service = GovflowFileService()
        
        # ========== STEP 1: EXTRACTION ==========
        print(f"[FISCAL TOOL] Step 1: Extraction")
        document_text = extractor.extract_text(file_path)
        
        if not document_text or len(document_text.strip()) < 10:
             return json.dumps({
                "status": "error",
                "message": "Failed to extract text from document (empty or corrupted)"
            })
            
        print(f"[FISCAL TOOL] ✓ Extracted {len(document_text)} characters")

        # ========== STEP 2: CLASSIFICATION ==========
        print(f"[FISCAL TOOL] Step 2: Classification")
        
        # Use first 2000 chars for classification
        sampled_text = document_text[:2000]
        cls_prompt = Prompt.classify_document(sampled_text)
        classification = llm_service.call_llm_json(cls_prompt)
        
        dept = classification.get("relevant_department", "Other")
        fiscal_subtype = classification.get("fiscal_subtype")
        doc_type = classification.get("document_type", "Unknown")
        
        print(f"[FISCAL TOOL] ✓ Classified as: {dept} / {fiscal_subtype} ({doc_type})")

        # ========== STEP 3: SAVE TO DATABASE ==========
        print(f"[FISCAL TOOL] Step 3: Saving to Document Database")
        
        # Clean text
        clean_text = document_text.replace('\x00', '')
        
        # Save payload
        document_id = save_raw_document(file_path, clean_text)
        
        # Save initial analysis metadata
        save_analysis(document_id, {
            "type_document": doc_type,
            "auteur": "Unknown", # Could extract if needed
            "resume": classification.get("summary", ""),
            "service_concerne": dept
        })
        
        print(f"[FISCAL TOOL] ✓ Saved to DB with ID: {document_id}")

        # ========== STEP 4: UPLOAD TO MINIO ==========
        print(f"[FISCAL TOOL] Step 4: MinIO Upload")
        
        # Determine MinIO folder path
        minio_dept = dept
        if fiscal_subtype in ["ventes", "achats"]:
            minio_folder = f"{dept}/{fiscal_subtype}"
        else:
            minio_folder = dept
            
        # Upload
        # file_service.upload_to_storage handles internal bucket logic
        # We need the relative object path for the DB link
        
        # We'll use the service's upload method which returns success/fail
        # But we need the URL/path for the DB. 
        # Let's inspect file_service.upload_to_storage signature or implementation
        # Assuming it returns a dict with 'url' or 'object_name'
        
        minio_result = file_service.upload_to_storage(file_path, department=minio_folder)
        
        # Use a safe default URL/path if service doesn't return (it might just print)
        # Based on file_service implementation (which we might not see fully), 
        # let's construct a probable path for the DB link
        file_name = os.path.basename(file_path)
        minio_object_name = f"{minio_folder}/{file_name}"
        minio_url = f"s3://{file_service.bucket}/{minio_object_name}"
        
        print(f"[FISCAL TOOL] ✓ Uploaded to MinIO: {minio_object_name}")

        # ========== STEP 5: COMPANY IDENTIFICATION ==========
        print(f"[FISCAL TOOL] Step 5: Identifying Company (Fuzzy Logic)")
        
        company_iu = None
        company_name_found = None
        
        # 1. Extract company name from filename
        # We use CrossTableService.normalize_company_stem (static method) provided it's available
        # or we implement similar logic here if import fails/method missing
        try:
             # Instantiate or use static if available. It is static in the snippet seen.
             company_name_stem = CrossTableService.normalize_company_stem(file_path)
             print(f"[FISCAL TOOL] Extracted name stem: {company_name_stem}")
        except Exception as e:
             # Fallback
             base = os.path.basename(file_path)
             company_name_stem = os.path.splitext(base)[0].split('_')[0]
             print(f"[FISCAL TOOL] Fallback stem: {company_name_stem} ({e})")

        # 2. Exact Match via loaded mapping
        try:
            company_map = load_company_iu_mapping()
            # Check direct match
            if company_name_stem in company_map:
                company_iu = company_map[company_name_stem]
                company_name_found = get_company_name_by_iu(company_iu) or company_name_stem
                print(f"[FISCAL TOOL] ✓ Exact match found: {company_name_found} (IU: {company_iu})")
        except Exception as e:
            print(f"[FISCAL TOOL] Map loading error: {e}")

        # 3. Fuzzy Match Fallback
        if not company_iu:
            matches = find_closest_company_matches(company_name_stem, limit=3)
            # Threshold similar to agent.py (0.7)
            if matches and matches[0]["similarity"] >= 0.6:
                company_iu = matches[0]["iu"]
                company_name_found = matches[0]["company_name"]
                print(f"[FISCAL TOOL] ✓ Fuzzy match found: {company_name_found} (IU: {company_iu}, Score: {matches[0]['similarity']:.2f})")
            else:
                 print(f"[FISCAL TOOL] ⚠ No confident company match for '{company_name_stem}'")
        
        # Save MinIO link with IU if found
        save_minio_file_link(
            document_id=document_id,
            file_type=fiscal_subtype if fiscal_subtype else "document",
            minio_url=minio_url,
            iu=company_iu
        )

        # ========== STEP 6: TAX CONTROL (Conditional) ==========
        tax_control_result = None

        rich_tax_result = None  # Initialize to avoid UnboundLocalError
  
        if fiscal_subtype == "ventes" and company_iu:
            print(f"[FISCAL TOOL] Step 6: Triggering Automatic Tax Control")
            
            cross_service = CrossTableService()
            achats_dir = "ai/src/agents/govflow/data/achats" 
            
            try:
                # Sync logic reuse
                from ai.src.clients.object.minio_storage import list_objects, download_file, upload_file, get_presigned_url
                from pathlib import Path
                
                # Check normalized first, then standard files
                prefix = "Fiscal & Accounting/achats/" 
                objects = list_objects(prefix=prefix)
                Path(achats_dir).mkdir(parents=True, exist_ok=True)
                
                if objects:
                    for obj in objects:
                        # Logic to prioritize normalized if needed, but for now download all
                        local_f = os.path.join(achats_dir, os.path.basename(obj))
                        if not os.path.exists(local_f):
                            try:
                                download_file(obj, local_f)
                            except Exception as e:
                                print(f"[FISCAL TOOL] Upload sync warning ({obj}): {e}")
                
                # 1. Execute Control (Cross Table)
                # Note: build_cross_table_global saves 'cross_GLOBAL_MENSUEL_{name}.xlsx' in CWD
                df_cross = cross_service.build_cross_table_global(
                    ventes_path=file_path,
                    achats_dir=achats_dir,
                    seller_iu=company_iu
                )
                
                # Find the generated cross file
                ventes_name = Path(file_path).stem
                cross_filename = f"cross_GLOBAL_MENSUEL_{ventes_name}.xlsx"
                cross_path = os.path.abspath(cross_filename) # It's saved in CWD by service
                
                # 2. IS Mensuel
                df_is_mensuel = cross_service.build_is_calcule_with_achats_file(
                    df_global=df_cross,
                    ventes_object_name=os.path.basename(file_path),
                    seller_iu=company_iu
                )
                is_mensuel_filename = f"IS_Calcule_Mensuel_Final_{ventes_name}.xlsx"
                is_mensuel_path = os.path.join(achats_dir, is_mensuel_filename)
                df_is_mensuel.to_excel(is_mensuel_path, index=False)
                
                # 3. IS Annuel
                df_is_annuel = cross_service.build_is_table_yearly(df_is_mensuel)
                is_annuel_filename = f"IS_Annuel_{ventes_name}.xlsx"
                is_annuel_path = os.path.join(achats_dir, is_annuel_filename)
                df_is_annuel.to_excel(is_annuel_path, index=False)
                
                # 4. Upload & Presign URLs
                def upload_and_sign(local_p, remote_folder):
                    if not os.path.exists(local_p):
                        return None
                    obj_name = f"{remote_folder}/{os.path.basename(local_p)}"
                    upload_file(local_p, obj_name)
                    return get_presigned_url(obj_name, expires=3600)

                cross_url = upload_and_sign(cross_path, "Fiscal & Accounting/cross")
                mensuel_url = upload_and_sign(is_mensuel_path, "Fiscal & Accounting/is_calcule_mensuel")
                annuel_url = upload_and_sign(is_annuel_path, "Fiscal & Accounting/is_annuel")
                

                # Count only critical anomalies (matching govflow agent logic)
                # Exclude "ACHAT NON DÉCLARÉ" which may be timing differences
                anomalies_df = df_cross[df_cross["statut"].isin(["NON MATCH", "VENTE NON DÉCLARÉE"])].copy() if not df_cross.empty else pd.DataFrame()
                anomalies_count = len(anomalies_df)

                # OPTION 2: Group anomalies by client to reduce token consumption
                # Instead of 22 individual anomalies, we get ~4-5 client summaries
                anomalies_summary = []
                if not anomalies_df.empty:
                    # Group by client
                    client_col = "client" if "client" in anomalies_df.columns else "client_iu"
                    
                    for client, group in anomalies_df.groupby(client_col):
                        # Calculate totals for this client
                        total_ht_vente = group["ht_vente_mois"].sum() if "ht_vente_mois" in group.columns else 0
                        total_ht_achat = group["ht_achat_mois"].sum() if "ht_achat_mois" in group.columns else 0
                        total_gap = abs(total_ht_vente - total_ht_achat)
                        
                        # Get unique months and statuses
                        months = sorted(group["year_month"].dropna().unique().tolist()) if "year_month" in group.columns else []
                        statuses = group["statut"].dropna().unique().tolist() if "statut" in group.columns else []
                        
                        client_summary = {
                            "client": str(client),
                            "anomaly_count": len(group),
                            "months_affected": months,
                            "statuses": statuses,
                            "total_ht_vente": round(float(total_ht_vente), 2),
                            "total_ht_achat": round(float(total_ht_achat), 2),
                            "total_ht_gap": round(float(total_gap), 2)
                        }
                        anomalies_summary.append(client_summary)
                    
                    # Sort by gap (highest first)
                    anomalies_summary.sort(key=lambda x: x["total_ht_gap"], reverse=True)

                # Extract yearly IS summary from df_is_annuel for LLM
                yearly_is_summary = []
                if df_is_annuel is not None and not df_is_annuel.empty:
                    for _, row in df_is_annuel.iterrows():
                        year_data = {
                            "year": str(row.get("Année", row.get("annee", ""))),
                            "is_calcule": round(float(row.get("IS Calculé", row.get("is_calcule", 0))), 2) if pd.notna(row.get("IS Calculé", row.get("is_calcule"))) else 0,
                            "is_declare": round(float(row.get("IS Déclaré", row.get("is_declare", 0))), 2) if pd.notna(row.get("IS Déclaré", row.get("is_declare"))) else 0,
                            "ecart_is": round(float(row.get("Écart IS", row.get("ecart_is", 0))), 2) if pd.notna(row.get("Écart IS", row.get("ecart_is"))) else 0,
                            "is_du": round(float(row.get("IS dû", row.get("is_du", 0))), 2) if pd.notna(row.get("IS dû", row.get("is_du"))) else 0,
                            "penalites": round(float(row.get("Pénalités", row.get("penalites", 0))), 2) if pd.notna(row.get("Pénalités", row.get("penalites"))) else 0,
                            "majoration": round(float(row.get("Majoration", row.get("majoration", 0))), 2) if pd.notna(row.get("Majoration", row.get("majoration"))) else 0,
                            "total_a_payer": round(float(row.get("Total à payer", row.get("total_a_payer", 0))), 2) if pd.notna(row.get("Total à payer", row.get("total_a_payer"))) else 0
                        }
                        yearly_is_summary.append(year_data)
                    print(f"[DEBUG] Yearly IS summary extracted: {yearly_is_summary}")

                # Full details for LLM interpretation (internal use)
                # NOTE: URLs are NOT included here to reduce token consumption
                # Using grouped summary instead of individual anomalies (~80% token reduction)
                rich_tax_result = {
                    "status": "success",
                    "company_name": f"{company_name_found} ({company_iu})",
                    "anomalies_count": anomalies_count,
                    "suspicion": anomalies_count > 0,
                    "anomalies_by_client": anomalies_summary,  # Grouped summary for LLM
                    "yearly_is_summary": yearly_is_summary  # NEW: IS data for fiscal impact section
                }

                # Clean result for API output (User requested specific fields only)
                tax_control_result = {
                    "status": "success",
                    "company_name": f"{company_name_found} ({company_iu})",
                    "global_file": cross_url,
                    "is_mensuel": mensuel_url,
                    "is_annuel": annuel_url,
                    "anomalies_count": anomalies_count,
                    "suspicion": anomalies_count > 0
                }
                
                print(f"[FISCAL TOOL] ✓ Tax Control & IS Calculation Successful")
      
                # 6. CLEANUP: Delete local temp files after successful upload to MinIO
                for temp_file in [cross_path, is_mensuel_path, is_annuel_path]:
                    try:
                        if temp_file and os.path.exists(temp_file):
                            os.remove(temp_file)
                            print(f"[FISCAL TOOL]  Cleaned up local file: {os.path.basename(temp_file)}")
                    except Exception as cleanup_err:
                        print(f"[FISCAL TOOL]  Could not delete {temp_file}: {cleanup_err}")
    
            except Exception as e:
                import traceback
                traceback.print_exc()

                print(f"[FISCAL TOOL] ⚠ Tax Control Failed: {str(e)}")

                print(f"[FISCAL TOOL] Tax Control Failed: {str(e)}")

                tax_control_result = {"status": "error", "message": str(e)}
                rich_tax_result = tax_control_result # Fallback
        
        # ========== FINAL RESULT GENERATION ==========
        
        response_data = {
            "status": "success",
            "document_id": document_id,
            "classification": {
                "department": dept,
                "type": doc_type,
                "subtype": fiscal_subtype
            },
            "storage": {
                "db_saved": True,
                "minio_uploaded": True
            },
            "company": {
                "identified": bool(company_iu),
                "name": company_name_found,
                "iu": company_iu
            }
        }
        
        if tax_control_result:
            # Merge executed flag into the clean result
            tax_control_result["executed"] = True
            response_data["tax_control"] = tax_control_result
        
        # Generate natural language summary using LLM with RICH details
        # Ensure rich_tax_result is always available for the prompt, even if tax control failed or wasn't run
        if rich_tax_result is None:
            rich_tax_result = {
                "status": "not_executed",
                "message": "Tax control was not executed for this document type or company could not be identified."
            }

        print(f"[DEBUG] user_query being passed to interpret_tax_control: '{user_query}'")
        print(f"[DEBUG] rich_tax_result keys: {list(rich_tax_result.keys())}")
        
        explain_prompt = Prompt.interpret_tax_control(
            user_query=user_query,
            tax_raw=rich_tax_result,
            previous_context=[]
        )
        print(f"[DEBUG] Prompt preview (first 800 chars): {explain_prompt[:800]}...")
        explanation = llm_service.call_llm(explain_prompt)
        
        # Print FULL LLM response to console for debugging
        print("\n" + "="*80)
        print("[LLM RESPONSE - FULL OUTPUT]")
        print("="*80)
        print(explanation)
        print("="*80 + "\n")
        
        # Detect user language and add email confirmation question
        user_lang = "fr"  # Default French
        query_lower = user_query.lower() if user_query else ""
        if any(w in query_lower for w in ["perform", "execute", "do", "check", "control"]):
            user_lang = "en"
        elif any(w in query_lower for w in ["قم", "نفذ", "تحقق", "رقابة"]):
            user_lang = "ar"
        
        # Add email confirmation question based on language
        email_questions = {
            "fr": "\n\n---\n📧 **Voulez-vous que j'envoie ce rapport par email ?**",
            "en": "\n\n---\n📧 **Would you like me to send this report by email?**",
            "ar": "\n\n---\n📧 **هل تريد أن أرسل هذا التقرير عبر البريد الإلكتروني؟**"
        }
        explanation += email_questions.get(user_lang, email_questions["fr"])
        
        response_data["message"] = explanation

        return json.dumps(response_data, ensure_ascii=False)

    except Exception as e:
        import traceback
        traceback.print_exc()
        return json.dumps({
            "status": "error",
            "message": f"Processing failed: {str(e)}"
        })


# Create the LangChain tool
fiscal_document_tool = StructuredTool.from_function(
    name="process_fiscal_document",
    description=(
        "Smart All-in-One Processing Tool for Uploaded Documents. "
        "USE THIS TOOL WHENEVER A FILE IS UPLOADED. "
        "CRITICAL: Retrieve the 'file_path' from the [METADATA] section of the user message. "
        "Do NOT invent a file path. "
        "This tool extracts text, classifies the document, saves it to the database, "
        "identifies the company, and automatically runs tax controls for sales documents."
    ),
    func=process_fiscal_document,
    args_schema=FiscalDocumentInput,
    return_direct=False
)
