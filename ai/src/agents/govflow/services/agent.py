

import os
import json
import re
from pathlib import Path
from ai.src.agents.govflow.prompts import Prompt
from dotenv import load_dotenv
from ai.src.clients.object.minio_storage import get_presigned_url 
import pandas as pd
from ai.src.agents.govflow.services.conversational_agent import ConversationalGovFlowAgent
from ai.src.agents.govflow.services.cross_table_service import CrossTableService
from ai.src.agents.govflow.services.extraction_service import ExtractionService
from ai.src.agents.govflow.services.llm_service import llm_service
from ai.src.agents.govflow.services.file_service import GovflowFileService
from ai.src.agents.govflow.db.db_utils import load_company_iu_mapping, save_raw_document, save_analysis ,save_minio_file_link
from ai.src.agents.govflow.db.db_utils import save_ventes_normalisees,save_achats_normalises,save_is_mensuel,save_is_annuel,save_cross_mensuel
 
from ai.src.data.db import engine
from typing import Optional, Tuple, Dict, Any, List
from ai.src.clients.object.minio_storage import list_objects
load_dotenv(dotenv_path=Path(__file__).resolve().parents[4] / ".env")
from ai.src.clients.object.minio_storage import list_objects


    
    

class GovFlowAgentService:

    def __init__(self, session_id: Optional[str] = None, user_id: Optional[str] = None):
        self.extractor = ExtractionService()
        self.llm = llm_service
        self.tax_service = CrossTableService()
        self.file_service = GovflowFileService()
        self.session_id = session_id 
        self.user_id = user_id  # Store user_id
        self.raw_text = None  
        self.current_document_id = None 
        self.company_iu_map = load_company_iu_mapping() 
        # Persist tax control result for email sending
        self.last_tax_control_result = None
        self.last_company_name = None
        self.last_tax_control_report = None  # LLM-formatted report text for email
        

 
    
        
    def _fiscal_subfolder(self, file_type: str) -> str:
        ft = (file_type or "other").lower().strip()
        ft = ft.replace("/", "_").replace(" ", "_")
        mapping = {
            "achats": "achats",
            "ventes": "ventes",
            "cross": "cross",
            "is_calcule_mensuel": "is_calcule_mensuel",
            "is_annuel": "is_annuel",
        }
        return mapping.get(ft, "other")
    
    
    def upload_achats_batch(self, file_paths: list[str]):
        
        results = []
        achats_folder = "Fiscal & Accounting/achats"

        for file_path in file_paths:
            try:
                extracted = self.extractor.extract_text(file_path)
                raw_text = json.dumps(extracted, ensure_ascii=False) if isinstance(extracted, dict) else str(extracted)

                document_id = save_raw_document(file_path, raw_text)

                # OPTIMISATION: Classification avec échantillonnage pour Excel/CSV
                from ai.src.agents.govflow.services.classification_utils import get_sampled_content_for_classification
                sampled_content = get_sampled_content_for_classification(file_path, raw_text, max_rows=5)
                
                cls_prompt = Prompt.classify_document(sampled_content)
                classification = self.llm.call_llm_json(cls_prompt)
                dept = self._normalize_department(classification.get("relevant_department"))

                # OPTIMISATION: Normalisation header-only pour Excel
                file_type, df_norm = None, None
                if file_path.lower().endswith(('.xlsx', '.xls')):
                    print(f"[OPTIMIZATION] Using header-only normalization for Excel file")
                    from ai.src.agents.govflow.services.header_normalization import normalize_header_only
                    file_type, df_norm = normalize_header_only(file_path, raw_text)
                else:
                    # Fallback pour PDF: utiliser la méthode classique
                    print(f"[FALLBACK] Using full normalization for non-Excel file")
                    file_type, df_norm = self.tax_service.llm_detect_and_normalize(raw_text)

                if file_type != "achats" or df_norm is None or df_norm.empty:
                    results.append({
                        "file": os.path.basename(file_path),
                        "status": "skipped",
                        "reason": f"type detecté = {file_type}",
                        "document_id": document_id
                    })
                    continue

                # save DB achats_normalises
                self._save_fiscal_table_to_db(document_id, "achats", df_norm)

                # export normalized local
                base, _ = os.path.splitext(file_path)
                normalized_path = f"{base}__normalized_achats.xlsx"
                df_norm.to_excel(normalized_path, index=False)

                # éviter duplicate MinIO
                object_name_orig = os.path.basename(file_path)
                object_name_norm = os.path.basename(normalized_path)

                minio_orig_key = f"{achats_folder}/{object_name_orig}"
                minio_norm_key = f"{achats_folder}/{object_name_norm}"

                up_orig_url = None
                up_norm_url = None

                if not self.file_service.exists_in_storage(minio_orig_key):
                    up_orig = self.file_service.upload_to_storage(file_path, department=achats_folder)
                    up_orig_url = up_orig["file_url"]
                else:
                    up_orig_url = self.file_service.upload_to_storage(file_path, department=achats_folder)["file_url"]

                if not self.file_service.exists_in_storage(minio_norm_key):
                    up_norm = self.file_service.upload_to_storage(normalized_path, department=achats_folder)
                    up_norm_url = up_norm["file_url"]
                else:
                    up_norm_url = self.file_service.upload_to_storage(normalized_path, department=achats_folder)["file_url"]

                save_minio_file_link(document_id, "achats", up_orig_url)
                if up_norm_url:
                    save_minio_file_link(document_id, "achats_normalized", up_norm_url)

                results.append({
                    "file": os.path.basename(file_path),
                    "status": "uploaded",
                    "document_id": document_id,
                    "file_type": "achats",
                    "file_url_original": up_orig_url,
                    "file_url_normalized": up_norm_url
                })
                
                if os.path.exists(normalized_path):
                    os.remove(normalized_path)
                    print(f"[INFO] Fichier normalisé supprimé : {normalized_path}")

            except Exception as e:
                results.append({
                    "file": os.path.basename(file_path),
                    "status": "error",
                    "error": str(e)
                })

        return results
   
    
    def _sync_achats_from_minio(self) -> Tuple[bool, List[str]]:
        """
        Télécharge tous les achats présents dans MinIO
        `Fiscal & Accounting/achats/`
        vers le dossier local mirroir.

        Return:
            (has_achats, local_paths)
        """
        prefix = "Fiscal & Accounting/achats/"
        objects = list_objects(prefix)

        if not objects:
            return False, []

        local_paths = []
        for obj_name in objects:
            try:
                # obj_name inclut déjà le prefix
                filename = os.path.basename(obj_name)
                local_path = os.path.join(self.local_achats_dir, filename)

                # évite re-download si déjà présent
                if not os.path.exists(local_path):

                    self.file_service.load_from_storage(
                        object_name=obj_name,  # full path
                        download_dir=self.local_achats_dir
                    )

                local_paths.append(local_path)
            except Exception as e:
                print(f"[ACHATS SYNC ERROR] {obj_name}: {e}")

        return True, local_paths
    def sync_achats_from_minio_if_needed(self, achats_local_dir: str):
        Path(achats_local_dir).mkdir(parents=True, exist_ok=True)

        local_files = list(Path(achats_local_dir).glob("*.*"))
        if local_files:
            return [str(p) for p in local_files]

        achats_folder = "Fiscal & Accounting/achats"
        downloaded = self.file_service.download_department(achats_folder, achats_local_dir)
        return downloaded
    
    def _save_fiscal_table_to_db(self, document_id: int, file_type: str, df_norm: pd.DataFrame):
        """
        Router central pour sauvegarder le DataFrame normalisé dans la bonne table SQL.
        """
        if not document_id or df_norm is None or df_norm.empty:
            return

        file_type = (file_type or "").lower().strip()
    
        if file_type == "ventes":
            save_ventes_normalisees(document_id, df_norm)
        elif file_type == "achats":
            save_achats_normalises(document_id, df_norm)
        elif file_type == "is_calcule_mensuel":
            save_is_mensuel(document_id, df_norm)
        elif file_type == "is_annuel":
            save_is_annuel(document_id, df_norm)
        elif file_type == "cross":
            save_cross_mensuel(document_id, df_norm)
        else:
            # "other" ou type non géré : on ne sauvegarde rien
            pass

    def _normalize_department(self, dept: str) -> str:
        """
        Force dept à être exactement: Administrative | Fiscal & Accounting | HR | Other
        """
        if not dept:
            return "Other"

        d = str(dept).strip().lower()
        mapping = {
            "administrative": "Administrative",
            "admin": "Administrative",
            "fiscal": "Fiscal & Accounting",
            "fiscal & accounting": "Fiscal & Accounting",
            "fiscal and accounting": "Fiscal & Accounting",
            "finance": "Fiscal & Accounting",
            "accounting": "Fiscal & Accounting",
            "hr": "HR",
            "human resources": "HR",
            "ressources humaines": "HR",
            "other": "Other",
            "autre": "Other",
        }

        return mapping.get(d, "Other")
    
    def upload_achats_files(self, file_paths: List[str], company_iu: Optional[str] = None) -> Dict[str, Any]:
        """
        Upload plusieurs fichiers ACHATS:
        - extract
        - classify + normalize (LLM)
        - save DB achats_normalises
        - upload original + normalized vers MinIO Fiscal & Accounting/achats
        
        Args:
            file_paths: List of file paths to upload
            company_iu: (Optional) Company IU. If provided, uses this IU directly 
                       instead of extracting from filename.
        """
        import time
        results = []
        achats_target_folder = "Fiscal & Accounting/achats"

        for file_path in file_paths:
            file_start = time.time()
            print(f"\n[PERF] ===== Processing {os.path.basename(file_path)} =====")
            
            try:
                print(f"\n[GovFlowAgent] Upload achats file: {file_path}")

                # ============================================================
                # NEW LOGIC: Use provided IU or extract from filename
                # ============================================================
                step_start = time.time()
                final_company_iu = None
                matched_company = None
                
                if company_iu:
                    # Case 1: IU provided directly by user
                    from ai.src.agents.govflow.db.db_utils import get_company_name_by_iu
                    company_name_from_iu = get_company_name_by_iu(company_iu)
                    
                    if not company_name_from_iu:
                        results.append({
                            "file": os.path.basename(file_path),
                            "status": "error",
                            "reason": f"Invalid company_iu: {company_iu} not found in database"
                        })
                        print(f"[VALIDATION FAILED] Invalid IU {company_iu}")
                        continue
                    
                    final_company_iu = company_iu
                    matched_company = company_name_from_iu
                    print(f"[UPLOAD ACHATS] Using provided IU: {company_iu} ({matched_company})")
                
                else:
                    # Case 2: Extract company name from filename (old behavior)
                    company_name = self.tax_service.normalize_company_stem(file_path)
                    final_company_iu = self.company_iu_map.get(company_name)
                    matched_company = None
                    
                    # If exact match found, get company name
                    if final_company_iu:
                        from ai.src.agents.govflow.db.db_utils import get_company_name_by_iu
                        matched_company = get_company_name_by_iu(final_company_iu)
                        print(f"[EXACT MATCH] Found company: {matched_company} (IU: {final_company_iu})")
                    
                    # FUZZY MATCHING FALLBACK
                    if not final_company_iu:
                        from ai.src.agents.govflow.db.db_utils import find_closest_company_matches
                        matches = find_closest_company_matches(company_name, limit=3)
                        
                        if matches and matches[0]["similarity"] >= 0.70:
                            # Auto-use best match if similarity ≥ 70%
                            final_company_iu = matches[0]["iu"]
                            matched_company = matches[0]["company_name"]
                            print(f"[FUZZY MATCH] Using {matched_company} (IU: {final_company_iu}) "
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
                                "file": os.path.basename(file_path),
                                "status": "error",
                                "reason": error_msg
                            })
                            print(f"[VALIDATION FAILED] {error_msg}")
                            continue  # Skip this file entirely
                
                print(f"[PERF] ✓ Validate company IU: {time.time() - step_start:.2f}s")

                step_start = time.time()
                extracted = self.extractor.extract_text(file_path)
                raw_text = json.dumps(extracted, ensure_ascii=False) if isinstance(extracted, dict) else extracted
                print(f"[PERF] ✓ Extract text: {time.time() - step_start:.2f}s")

                # 1) save_raw_document
                step_start = time.time()
                document_id = save_raw_document(file_path, str(raw_text))
                print(f"[PERF] ✓ Save raw document: {time.time() - step_start:.2f}s")

                # 2) OPTIMISATION: Classification avec échantillonnage
                step_start = time.time()
                from ai.src.agents.govflow.services.classification_utils import get_sampled_content_for_classification
                sampled_content = get_sampled_content_for_classification(file_path, str(raw_text), max_rows=5)
                
                cls_prompt = Prompt.classify_document(sampled_content)
                classification = self.llm.call_llm_json(cls_prompt)
                dept = self._normalize_department(classification.get("relevant_department"))
                print(f"[PERF] ✓ Classification LLM: {time.time() - step_start:.2f}s")

                normalized_info = None

                # 3) Normalisation fiscale uniquement si Fiscal & Accounting
                if dept == "Fiscal & Accounting":
                    step_start = time.time()
                    # OPTIMISATION: Header-only pour Excel
                    file_type, df_norm = None, None
                    if file_path.lower().endswith(('.xlsx', '.xls')):
                        print(f"[OPTIMIZATION] Using header-only normalization for Excel file")
                        from ai.src.agents.govflow.services.header_normalization import normalize_header_only
                        file_type, df_norm = normalize_header_only(file_path, str(raw_text))
                    else:
                        # Fallback pour PDF
                        table_text = extracted if isinstance(extracted, str) else str(raw_text)
                        file_type, df_norm = self.tax_service.llm_detect_and_normalize(table_text)
                    print(f"[PERF] ✓ Normalization: {time.time() - step_start:.2f}s")

                    if file_type != "none" and df_norm is not None and not df_norm.empty:
                        if file_type != "achats":
                            results.append({
                                "file": os.path.basename(file_path),
                                "document_id": document_id,
                                "status": "skipped",
                                "reason": f"Type fiscal détecté = {file_type}, pas achats."
                            })
                            print(f"[PERF] File skipped (wrong type)")
                            continue

                        # 3bis) sauvegarde dans achats_normalises
                        step_start = time.time()
                        self._save_fiscal_table_to_db(document_id, "achats", df_norm)
                        print(f"[PERF] ✓ Save to DB: {time.time() - step_start:.2f}s")

                        step_start = time.time()
                        base, _ = os.path.splitext(file_path)
                        normalized_path = f"{base}__normalized_achats.xlsx"
                        df_norm.to_excel(normalized_path, index=False)
                        print(f"[PERF] ✓ Create normalized Excel: {time.time() - step_start:.2f}s")

                        normalized_info = {
                            "file_type": "achats",
                            "normalized_file_path": normalized_path,
                            "normalized_columns": list(df_norm.columns),
                            "row_count": int(len(df_norm)),
                        }

                if not normalized_info:
                    results.append({
                        "file": os.path.basename(file_path),
                        "document_id": document_id,
                        "status": "error",
                        "reason": "Fichier non reconnu comme achats fiscal."
                    })
                    print(f"[PERF] File not recognized as achats fiscal")
                    continue

                # 4) Upload original + normalisé vers MinIO
                step_start = time.time()
                up_orig = self.file_service.upload_to_storage(
                    file_path, department=achats_target_folder
                )
                print(f"[PERF] ✓ Upload original to MinIO: {time.time() - step_start:.2f}s")

                step_start = time.time()
                up_norm = self.file_service.upload_to_storage(
                    normalized_info["normalized_file_path"],
                    department=achats_target_folder
                )
                print(f"[PERF] ✓ Upload normalized to MinIO: {time.time() - step_start:.2f}s")
                
                # Save MinIO file links (final_company_iu already validated at start of loop)
                save_minio_file_link(document_id, "achats", up_orig["file_url"], iu=final_company_iu)

                save_minio_file_link(document_id, "achats_normalized", up_norm["file_url"], iu=final_company_iu)
                # Suppression du fichier normalisé local après upload
                if os.path.exists(normalized_info["normalized_file_path"]):
                    os.remove(normalized_info["normalized_file_path"])
                    print(f"[INFO] Fichier normalisé supprimé : {normalized_info['normalized_file_path']}")

                # 5) Préparation du payload pour document_analysis
                step_start = time.time()
                analysis_payload = {
                    "type_document": classification.get("type_document"),
                    "auteur": classification.get("author"),
                    "service_concerne": dept,
                    "resume": None,
                }

                # 6) Sauvegarde dans document_analysis
                save_analysis(document_id, analysis_payload)
                print(f"[PERF] ✓ Save analysis: {time.time() - step_start:.2f}s")

                results.append({
                    "file": os.path.basename(file_path),
                    "document_id": document_id,
                    "status": "uploaded",
                    # "original_url": up_orig["file_url"],
                    # "normalized_url": up_norm["file_url"],
                    "row_count": normalized_info["row_count"]
                })
                
                print(f"[PERF] ===== TOTAL for {os.path.basename(file_path)}: {time.time() - file_start:.2f}s =====\n")

            except Exception as e:
                print(f"[PERF] ERROR after {time.time() - file_start:.2f}s: {e}")
                results.append({
                    "file": os.path.basename(file_path),
                    "status": "error",
                    "reason": str(e)
                })

        return {
            "status": "completed",
            "uploaded_count": len([r for r in results if r["status"] == "uploaded"]),
            "results": results
        }

    def upload_ventes_files(self, file_paths: List[str], company_iu: Optional[str] = None) -> Dict[str, Any]:
        """
        Upload plusieurs fichiers VENTES:
        - extract
        - classify + normalize (LLM)
        - save DB ventes_normalisees
        - upload original + normalized vers MinIO Fiscal & Accounting/ventes
        
        Args:
            file_paths: List of file paths to upload
            company_iu: (Optional) Company IU. If provided, uses this IU directly 
                       instead of extracting from filename.
        """
        import time
        results = []
        ventes_target_folder = "Fiscal & Accounting/ventes"

        for file_path in file_paths:
            file_start = time.time()
            print(f"\n[PERF] ===== Processing VENTES {os.path.basename(file_path)} =====")
            
            try:
                print(f"\n[GovFlowAgent] Upload ventes file: {file_path}")

                # ============================================================
                # Validate IU or extract from filename
                # ============================================================
                step_start = time.time()
                final_company_iu = None
                matched_company = None
                
                if company_iu:
                    # Case 1: IU provided directly by user
                    from ai.src.agents.govflow.db.db_utils import get_company_name_by_iu
                    company_name_from_iu = get_company_name_by_iu(company_iu)
                    
                    if not company_name_from_iu:
                        results.append({
                            "file": os.path.basename(file_path),
                            "status": "error",
                            "reason": f"Invalid company_iu: {company_iu} not found in database"
                        })
                        print(f"[VALIDATION FAILED] Invalid IU {company_iu}")
                        continue
                    
                    final_company_iu = company_iu
                    matched_company = company_name_from_iu
                    print(f"[UPLOAD VENTES] Using provided IU: {company_iu} ({matched_company})")
                
                else:
                    # Case 2: Extract company name from filename (old behavior)
                    company_name = self.tax_service.normalize_company_stem(file_path)
                    final_company_iu = self.company_iu_map.get(company_name)
                    matched_company = None
                    
                    # If exact match found, get company name
                    if final_company_iu:
                        from ai.src.agents.govflow.db.db_utils import get_company_name_by_iu
                        matched_company = get_company_name_by_iu(final_company_iu)
                        print(f"[EXACT MATCH] Found company: {matched_company} (IU: {final_company_iu})")
                    
                    # FUZZY MATCHING FALLBACK
                    if not final_company_iu:
                        from ai.src.agents.govflow.db.db_utils import find_closest_company_matches
                        matches = find_closest_company_matches(company_name, limit=3)
                        
                        if matches and matches[0]["similarity"] >= 0.70:
                            # Auto-use best match if similarity ≥ 70%
                            final_company_iu = matches[0]["iu"]
                            matched_company = matches[0]["company_name"]
                            print(f"[FUZZY MATCH] Using {matched_company} (IU: {final_company_iu}) "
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
                                "file": os.path.basename(file_path),
                                "status": "error",
                                "reason": error_msg
                            })
                            print(f"[VALIDATION FAILED] {error_msg}")
                            continue  # Skip this file entirely
                
                print(f"[PERF] ✓ Validate company IU: {time.time() - step_start:.2f}s")

                step_start = time.time()
                extracted = self.extractor.extract_text(file_path)
                raw_text = json.dumps(extracted, ensure_ascii=False) if isinstance(extracted, dict) else extracted
                print(f"[PERF] ✓ Extract text: {time.time() - step_start:.2f}s")

                # 1) save_raw_document
                step_start = time.time()
                document_id = save_raw_document(file_path, str(raw_text))
                print(f"[PERF] ✓ Save raw document: {time.time() - step_start:.2f}s")

                # 2) OPTIMISATION: Classification avec échantillonnage
                step_start = time.time()
                from ai.src.agents.govflow.services.classification_utils import get_sampled_content_for_classification
                sampled_content = get_sampled_content_for_classification(file_path, str(raw_text), max_rows=5)
                
                cls_prompt = Prompt.classify_document(sampled_content)
                classification = self.llm.call_llm_json(cls_prompt)
                dept = self._normalize_department(classification.get("relevant_department"))
                print(f"[PERF] ✓ Classification LLM: {time.time() - step_start:.2f}s")

                normalized_info = None

                # 3) Normalisation fiscale uniquement si Fiscal & Accounting
                if dept == "Fiscal & Accounting":
                    step_start = time.time()
                    # OPTIMISATION: Header-only pour Excel
                    file_type, df_norm = None, None
                    if file_path.lower().endswith(('.xlsx', '.xls')):
                        print(f"[OPTIMIZATION] Using header-only normalization for Excel file")
                        from ai.src.agents.govflow.services.header_normalization import normalize_header_only
                        file_type, df_norm = normalize_header_only(file_path, str(raw_text))
                    else:
                        # Fallback pour PDF
                        table_text = extracted if isinstance(extracted, str) else str(raw_text)
                        file_type, df_norm = self.tax_service.llm_detect_and_normalize(table_text)
                    print(f"[PERF] ✓ Normalization: {time.time() - step_start:.2f}s")

                    if file_type != "none" and df_norm is not None and not df_norm.empty:
                        if file_type != "ventes":
                            results.append({
                                "file": os.path.basename(file_path),
                                "document_id": document_id,
                                "status": "skipped",
                                "reason": f"Type fiscal détecté = {file_type}, pas ventes."
                            })
                            print(f"[PERF] File skipped (wrong type)")
                            continue

                        # 3bis) sauvegarde dans ventes_normalisees
                        step_start = time.time()
                        self._save_fiscal_table_to_db(document_id, "ventes", df_norm)
                        print(f"[PERF] ✓ Save to DB: {time.time() - step_start:.2f}s")

                        step_start = time.time()
                        base, _ = os.path.splitext(file_path)
                        normalized_path = f"{base}__normalized_ventes.xlsx"
                        df_norm.to_excel(normalized_path, index=False)
                        print(f"[PERF] ✓ Create normalized Excel: {time.time() - step_start:.2f}s")

                        normalized_info = {
                            "file_type": "ventes",
                            "normalized_file_path": normalized_path,
                            "normalized_columns": list(df_norm.columns),
                            "row_count": int(len(df_norm)),
                        }

                if not normalized_info:
                    results.append({
                        "file": os.path.basename(file_path),
                        "document_id": document_id,
                        "status": "error",
                        "reason": "Fichier non reconnu comme ventes fiscal."
                    })
                    print(f"[PERF] File not recognized as ventes fiscal")
                    continue

                # 4) Upload original + normalisé vers MinIO
                step_start = time.time()
                up_orig = self.file_service.upload_to_storage(
                    file_path, department=ventes_target_folder
                )
                print(f"[PERF] ✓ Upload original to MinIO: {time.time() - step_start:.2f}s")

                step_start = time.time()
                up_norm = self.file_service.upload_to_storage(
                    normalized_info["normalized_file_path"],
                    department=ventes_target_folder
                )
                print(f"[PERF] ✓ Upload normalized to MinIO: {time.time() - step_start:.2f}s")
                
                # Save MinIO file links (final_company_iu already validated at start of loop)
                save_minio_file_link(document_id, "ventes", up_orig["file_url"], iu=final_company_iu)
                save_minio_file_link(document_id, "ventes_normalized", up_norm["file_url"], iu=final_company_iu)
                
                # Suppression du fichier normalisé local après upload
                if os.path.exists(normalized_info["normalized_file_path"]):
                    os.remove(normalized_info["normalized_file_path"])
                    print(f"[INFO] Fichier normalisé supprimé : {normalized_info['normalized_file_path']}")

                # 5) Préparation du payload pour document_analysis
                step_start = time.time()
                analysis_payload = {
                    "type_document": classification.get("type_document"),
                    "auteur": classification.get("author"),
                    "service_concerne": dept,
                    "resume": None,
                }

                # 6) Sauvegarde dans document_analysis
                save_analysis(document_id, analysis_payload)
                print(f"[PERF] ✓ Save analysis: {time.time() - step_start:.2f}s")

                results.append({
                    "file": os.path.basename(file_path),
                    "document_id": document_id,
                    "status": "uploaded",
                    "row_count": normalized_info["row_count"]
                })
                
                print(f"[PERF] ===== TOTAL for {os.path.basename(file_path)}: {time.time() - file_start:.2f}s =====\n")

            except Exception as e:
                print(f"[PERF] ERROR after {time.time() - file_start:.2f}s: {e}")
                results.append({
                    "file": os.path.basename(file_path),
                    "status": "error",
                    "reason": str(e)
                })

        return {
            "status": "completed",
            "uploaded_count": len([r for r in results if r["status"] == "uploaded"]),
            "results": results
        }
        
    # # Upload multiple achats files pipeline
    # def upload_achats_files(self, file_paths: List[str]) -> Dict[str, Any]:
    #     """
    #     Upload plusieurs fichiers ACHATS:
    #     - extract
    #     - classify + normalize (LLM)
    #     - save DB achats_normalises
    #     - upload original + normalized vers MinIO Fiscal & Accounting/achats
    #     """
    #     results = []
    #     achats_target_folder = "Fiscal & Accounting/achats"

    #     for file_path in file_paths:
    #         try:
    #             print(f"\n[GovFlowAgent] Upload achats file: {file_path}")

    #             extracted = self.extractor.extract_text(file_path)
    #             raw_text = json.dumps(extracted, ensure_ascii=False) if isinstance(extracted, dict) else extracted

    #             # 1) save_raw_document
    #             document_id = save_raw_document(file_path, str(raw_text))

    #             # 2) Classification
    #             cls_prompt = Prompt.classify_document(str(raw_text))
    #             classification = self.llm.call_llm_json(cls_prompt)
    #             dept = self._normalize_department(classification.get("relevant_department"))

    #             normalized_info = None

    #             # 3) Normalisation fiscale uniquement si Fiscal & Accounting
    #             if dept == "Fiscal & Accounting":
    #                 table_text = extracted if isinstance(extracted, str) else str(raw_text)
    #                 file_type, df_norm = self.tax_service.llm_detect_and_normalize(table_text)

    #                 if file_type != "none" and df_norm is not None and not df_norm.empty:
    #                     if file_type != "achats":
    #                         results.append({
    #                             "file": os.path.basename(file_path),
    #                             "document_id": document_id,
    #                             "status": "skipped",
    #                             "reason": f"Type fiscal détecté = {file_type}, pas achats."
    #                         })
    #                         continue

    #                     # 3bis) sauvegarde dans achats_normalises
    #                     self._save_fiscal_table_to_db(document_id, "achats", df_norm)

    #                     base, _ = os.path.splitext(file_path)
    #                     normalized_path = f"{base}__normalized_achats.xlsx"
    #                     df_norm.to_excel(normalized_path, index=False)

    #                     normalized_info = {
    #                         "file_type": "achats",
    #                         "normalized_file_path": normalized_path,
    #                         "normalized_columns": list(df_norm.columns),
    #                         "row_count": int(len(df_norm)),
    #                     }

    #             if not normalized_info:
    #                 results.append({
    #                     "file": os.path.basename(file_path),
    #                     "document_id": document_id,
    #                     "status": "error",
    #                     "reason": "Fichier non reconnu comme achats fiscal."
    #                 })
    #                 continue

    #             # 4) Upload original + normalisé vers MinIO
    #             up_orig = self.file_service.upload_to_storage(
    #                 file_path, department=achats_target_folder
    #             )

    #             up_norm = self.file_service.upload_to_storage(
    #                 normalized_info["normalized_file_path"],
    #                 department=achats_target_folder
    #             )
    #             save_minio_file_link(document_id, "achats", up_orig["file_url"])
    #             save_minio_file_link(document_id, "achats_normalized", up_norm["file_url"])
    #             # Suppression du fichier normalisé local après upload
    #             if os.path.exists(normalized_info["normalized_file_path"]):
    #                 os.remove(normalized_info["normalized_file_path"])
    #                 print(f"[INFO] Fichier normalisé supprimé : {normalized_info['normalized_file_path']}")

    #             # 5) Préparation du payload pour document_analysis
    #             analysis_payload = {
    #                 "type_document": classification.get("type_document"),
    #                 "auteur": classification.get("author"),
    #                 "service_concerne": dept,
    #                 "resume": None,
    #             }

    #             # 6) Sauvegarde dans document_analysis
    #             save_analysis(document_id, analysis_payload)

    #             results.append({
    #                 "file": os.path.basename(file_path),
    #                 "document_id": document_id,
    #                 "status": "uploaded",
    #                 # "original_url": up_orig["file_url"],
    #                 # "normalized_url": up_norm["file_url"],
    #                 "row_count": normalized_info["row_count"]
    #             })

    #         except Exception as e:
    #             results.append({
    #                 "file": os.path.basename(file_path),
    #                 "status": "error",
    #                 "reason": str(e)
    #             })

    #     return {
    #         "status": "completed",
    #         "uploaded_count": len([r for r in results if r["status"] == "uploaded"]),
    #         "results": results
    #     }


    
    
    
    def handle_fiscal_accounting(self, file_path: str, raw_text, document_id: int):
        ext = Path(file_path).suffix.lower()
        table_text = str(raw_text)
        
        file_type, df_norm = self.tax_service.llm_detect_and_normalize(table_text)

        if file_type == "none" or df_norm is None or df_norm.empty:
            return {
                "file_type": "none",
                "normalized_columns": [],
                "row_count": 0,
                "normalized_file_path": None,
                "normalized_preview": []
            }

        # SAVE dans la base via tes fonctions
        self._save_fiscal_table_to_db(document_id, file_type, df_norm)
        # Export excel 
        base, _ = os.path.splitext(file_path)
        normalized_path = f"{base}__normalized_{file_type}.xlsx"
        df_norm.to_excel(normalized_path, index=False)

        return {
            "file_type": file_type,
            "normalized_columns": list(df_norm.columns),
            "row_count": int(len(df_norm)),
            "normalized_file_path": normalized_path
        }



    def run_conversation_only(self, user_query: str):
            # Initialisation de l'agent conversationnel avec des valeurs appropriées
            agent = ConversationalGovFlowAgent(
                raw_text="",
                engine=engine,  
                session_id=self.session_id,
                source_file_path=None,  
                initial_classification=None,
                document_id=None,
                user_id=self.user_id  # Pass user_id
            )

            return agent.run_conversation_only(user_query)

    def run_conversation_only_stream(self, user_query: str):
        """Streaming version of run_conversation_only."""
        # Use persisted raw_text from previous file upload (if any)
        agent = ConversationalGovFlowAgent(
            raw_text=self.raw_text or "",  # Use stored document from session
            engine=engine,  
            session_id=self.session_id,
            source_file_path=None,  
            initial_classification=None,
            document_id=None,
            user_id=self.user_id,
            last_tax_control_result=self.last_tax_control_result,  # Pass persisted result
            last_company_name=self.last_company_name,  # Pass persisted company name
            last_tax_control_report=self.last_tax_control_report  # Pass persisted report text
        )
        for event in agent.run_stream(user_query):
            # Store updated tax control result back to service
            if event.get("type") == "done" and event.get("task") == "tax_control_task":
                if event.get("raw") and event["raw"].get("status") == "success":
                    self.last_tax_control_result = event.get("raw")
                    self.last_company_name = agent.last_company_name
                    self.last_tax_control_report = agent.last_tax_control_report
            # IMPORTANT: After email sent, ensure result persists for future emails
            if event.get("type") == "done" and event.get("task") == "send_email":
                # Keep result from agent (don't clear it!)
                if agent.last_tax_control_result:
                    self.last_tax_control_result = agent.last_tax_control_result
                    self.last_company_name = agent.last_company_name
                    self.last_tax_control_report = agent.last_tax_control_report
                    print(f"[EMAIL] Result kept for future emails - company: {self.last_company_name}")
            yield event


    def analyze_document_task_stream(self, file_path: str, user_query: str):
        """
        Streaming version of analyze_document_task.
        Yields SSE events during LLM interpretation for real-time streaming.
        """
        print(f"\n[GovFlowAgent] Analyzing file (STREAMING): {file_path}")

        try:
            # 1) Extract raw text
            extracted = self.extractor.extract_text(file_path)
            raw_text = json.dumps(extracted, ensure_ascii=False) if isinstance(extracted, dict) else extracted
            
            # Store raw_text in session for follow-up requests (e.g., "summarize this document")
            self.raw_text = raw_text

            # 2) Save raw document
            document_id = save_raw_document(file_path, str(raw_text))

            # 3) Classification
            from ai.src.agents.govflow.services.classification_utils import get_sampled_content_for_classification
            sampled_content = get_sampled_content_for_classification(file_path, str(raw_text), max_rows=5)
            cls_prompt = Prompt.classify_document(sampled_content)
            classification = self.llm.call_llm_json(cls_prompt)
            dept = self._normalize_department(classification.get("relevant_department"))

            print("[Classification First]", classification)
            print("[Department]", dept)

            # Extract company IU
            company_iu = classification.get("company_iu")
            if not company_iu or company_iu == "null":
                company_name = self.tax_service.normalize_company_stem(file_path)
                company_iu = self.company_iu_map.get(company_name)
            print(f"[Company IU] {company_iu}")

            normalized_info = None

            # 4) Fiscal normalization if needed
            if dept == "Fiscal & Accounting":
                try:
                    file_type, df_norm = None, None
                    if file_path.lower().endswith(('.xlsx', '.xls')):
                        from ai.src.agents.govflow.services.header_normalization import normalize_header_only
                        file_type, df_norm = normalize_header_only(file_path, str(raw_text))
                    else:
                        table_text = extracted if isinstance(extracted, str) else str(raw_text)
                        file_type, df_norm = self.tax_service.llm_detect_and_normalize(table_text)

                    if file_type != "none" and df_norm is not None and not df_norm.empty:
                        self._save_fiscal_table_to_db(document_id, file_type, df_norm)
                        base, _ = os.path.splitext(file_path)
                        normalized_path = f"{base}__normalized_{file_type}.xlsx"
                        df_norm.to_excel(normalized_path, index=False)
                        normalized_info = {
                            "file_type": file_type,
                            "normalized_file_path": normalized_path,
                            "normalized_columns": list(df_norm.columns),
                            "row_count": int(len(df_norm)),
                        }
                except Exception as fe:
                    print(f"[Fiscal Normalize] skipped (error): {fe}")

            # 5) Create agent and STREAM the response
            agent = ConversationalGovFlowAgent(
                raw_text=str(raw_text),
                engine=engine,
                session_id=self.session_id,
                source_file_path=file_path,
                initial_classification=classification,
                document_id=document_id,
                user_id=self.user_id
            )

            # Stream the LLM response
            analysis_data = None
            for event in agent.run_stream(user_query):
                if event.get("type") == "done":
                    analysis_data = event
                yield event

            # 6) Post-processing after streaming is done
            if analysis_data:
                task = analysis_data.get("task")
                
                # Handle tax control files - persist result for email sending
                if task == "tax_control_task":
                    tax_raw = analysis_data.get("raw") or {}
                    analysis_data["has_alert"] = bool(tax_raw.get("suspicion"))
                    analysis_data["anomalies_count"] = int(tax_raw.get("anomalies_count", 0))
                    # Store for email sending in follow-up messages
                    if tax_raw.get("status") == "success":
                        self.last_tax_control_result = tax_raw
                        self.last_company_name = agent.last_company_name
                        self.last_tax_control_report = agent.last_tax_control_report  # Store report text
                        print(f"[EMAIL] Stored tax control result for email - company: {self.last_company_name}")


                # Upload files
                dept_folder = dept
                if dept == "Fiscal & Accounting" and normalized_info:
                    subfolder = self._fiscal_subfolder(normalized_info.get("file_type"))
                    dept_folder = f"{dept}/{subfolder}"

                upload_orig = self.file_service.upload_to_storage(file_path, department=dept_folder)
                file_type_for_link = normalized_info.get("file_type") if normalized_info else "document"
                save_minio_file_link(document_id, file_type_for_link, upload_orig["file_url"], iu=company_iu)

                if normalized_info and normalized_info.get("normalized_file_path"):
                    upload_norm = self.file_service.upload_to_storage(
                        normalized_info["normalized_file_path"], department=dept_folder
                    )
                    save_minio_file_link(document_id, f"{file_type_for_link}_normalized", upload_norm["file_url"], iu=company_iu)
                    if os.path.exists(normalized_info["normalized_file_path"]):
                        os.remove(normalized_info["normalized_file_path"])

                # Save analysis
                payload = {
                    "type_document": classification.get("type_document"),
                    "auteur": classification.get("author"),
                    "service_concerne": dept,
                    "resume": analysis_data.get("result") if task == "summary" else "",
                }
                save_analysis(document_id, payload)

        except Exception as e:
            print(f"[STREAM ERROR] {e}")
            yield {"type": "error", "message": str(e)}
        finally:
            if file_path and os.path.exists(file_path):
                try:
                    os.remove(file_path)
                    print(f"[INFO] Fichier input supprimé : {file_path}")
                except (FileNotFoundError, OSError):
                    pass


    def analyze_document_task(self, file_path: str, user_query: str):
        print(f"\n[GovFlowAgent] Analyzing file: {file_path}")

        try:
            # 1) Extract raw text pour tout type de fichier
            extracted = self.extractor.extract_text(file_path)

            if isinstance(extracted, dict):
                raw_text = json.dumps(extracted, ensure_ascii=False)
            else:
                raw_text = extracted

            # 2) Save raw document
            document_id = save_raw_document(file_path, str(raw_text))

            # 3) OPTIMISATION: Classification avec échantillonnage
            from ai.src.agents.govflow.services.classification_utils import get_sampled_content_for_classification
            sampled_content = get_sampled_content_for_classification(file_path, str(raw_text), max_rows=5)
            
            cls_prompt = Prompt.classify_document(sampled_content)
            classification = self.llm.call_llm_json(cls_prompt)
            dept_raw = classification.get("relevant_department")
            dept = self._normalize_department(dept_raw)

            print("[Classification First]", classification)
            print("[Department]", dept)
            
            # Extract company IU from classification
            company_iu = classification.get("company_iu")
            if not company_iu or company_iu == "null":
                company_name = self.tax_service.normalize_company_stem(file_path)
                company_iu = self.company_iu_map.get(company_name)
            print(f"[Company IU] {company_iu}")

            normalized_info = None

            # 4) Normalisation fiscale éventuelle
            if dept == "Fiscal & Accounting":
                try:
                    # OPTIMISATION: Header-only pour Excel
                    file_type, df_norm = None, None
                    if file_path.lower().endswith(('.xlsx', '.xls')):
                        print(f"[OPTIMIZATION] Using header-only normalization for Excel file")
                        from ai.src.agents.govflow.services.header_normalization import normalize_header_only
                        file_type, df_norm = normalize_header_only(file_path, str(raw_text))
                    else:
                        # Fallback pour PDF
                        table_text = extracted if isinstance(extracted, str) else str(raw_text)
                        file_type, df_norm = self.tax_service.llm_detect_and_normalize(table_text)

                    if file_type != "none" and df_norm is not None and not df_norm.empty:
                        # SAVE DB via tes fonctions
                        self._save_fiscal_table_to_db(document_id, file_type, df_norm)

                        #  Excel sans colonnes internes
                        # df_export = df_norm.drop(columns=["date_str", "year", "month"], errors="ignore")
                        base, _ = os.path.splitext(file_path)
                        normalized_path = f"{base}__normalized_{file_type}.xlsx"
                        df_norm.to_excel(normalized_path, index=False)

                        normalized_info = {
                            "file_type": file_type,
                            "normalized_file_path": normalized_path,
                            "normalized_columns": list(df_norm.columns),
                            "row_count": int(len(df_norm)),
                            # "normalized_preview": df_norm.head(20).to_dict(orient="records"),
                        }
                except Exception as fe:
                    print(f"[Fiscal Normalize] skipped (error): {fe}")
                    normalized_info = {
                        "file_type": "none",
                        "normalized_file_path": None,
                        "normalized_columns": [],
                        "row_count": 0,
                        # "normalized_preview": []
                    }
            

            # 5) Exécution de la tâche utilisateur (dont tax_control_task)
            agent = ConversationalGovFlowAgent(
                raw_text=str(raw_text),
                engine=engine,
                session_id=self.session_id,
                source_file_path=file_path,
                initial_classification=classification, 
                document_id=document_id,
                user_id=self.user_id  # Pass user_id
            )
            

            analysis_data = agent.run(user_query)


            # 6) Si c’est un contrôle fiscal, uploader les 3 fichiers dans MinIO
            if analysis_data.get("task") == "tax_control_task":
               
                tax_raw = analysis_data.get("raw") or {}
                analysis_data["has_alert"] = bool(tax_raw.get("suspicion"))
                analysis_data["anomalies_count"] = int(tax_raw.get("anomalies_count", 0))
                
            # 6) Upload original (+ normalisé) comme avant
            dept_folder = dept
            if dept == "Fiscal & Accounting" and normalized_info:
                subfolder = self._fiscal_subfolder(normalized_info.get("file_type"))
                dept_folder = f"{dept}/{subfolder}"

            upload_orig = self.file_service.upload_to_storage(
                file_path,
                department=dept_folder
            )
            
            # CRITIQUE: Sauvegarder le lien MinIO en base pour récupération ultérieure
            file_type_for_link = normalized_info.get("file_type") if normalized_info else "document"
            save_minio_file_link(document_id, file_type_for_link, upload_orig["file_url"], iu=company_iu)

            upload_norm_url = None
            if normalized_info and normalized_info.get("normalized_file_path"):
                upload_norm = self.file_service.upload_to_storage(
                    normalized_info["normalized_file_path"],
                    department=dept_folder
                )
                upload_norm_url = upload_norm["file_url"]
                
                # Sauvegarder le lien du fichier normalisé
                save_minio_file_link(document_id, f"{file_type_for_link}_normalized", upload_norm_url, iu=company_iu)
                
                # Suppression du fichier normalisé local après upload
                if os.path.exists(normalized_info["normalized_file_path"]):
                    os.remove(normalized_info["normalized_file_path"])
                    print(f"[INFO] Fichier normalisé supprimé : {normalized_info['normalized_file_path']}")

            #  SAVE in document_analysis (IMPORTANT FIX)

            payload = {
                "type_document": classification.get("type_document"),
                "auteur": classification.get("author"),
                "service_concerne": classification.get("relevant_department"),
                "resume": None,
            }

            task = analysis_data.get("task")
            if task == "summary":
                raw_sum = analysis_data.get("raw") or {}
                payload["resume"] = raw_sum.get("global_summary") or analysis_data.get("result")
                

            else :
                payload["resume"] = ""

                
            save_analysis(document_id, payload)

            return {
                "document_id": document_id,
                "analysis_data": analysis_data,
                "initial_classification": classification,
                "fiscal_normalization": normalized_info,
                "file_url_original": upload_orig["file_url"],
                "file_url_normalized": upload_norm_url,
                "minio_department": dept,
                "status": "completed"
            }

        except Exception as e:
            print(f"[ERROR] Analysis failed for {file_path}: {e}")
            return None
        
        finally:
            # Suppression du fichier input local après traitement
            # Note: Le fichier peut déjà avoir été supprimé par le cleanup automatique
            if file_path:
                try:
                    if os.path.exists(file_path):
                        os.remove(file_path)
                        print(f"[INFO] Fichier input supprimé : {file_path}")
                except (FileNotFoundError, OSError) as e:
                    # Le dossier/fichier a déjà été supprimé par le cleanup automatique
                    print(f"[INFO] Fichier déjà supprimé par le cleanup automatique : {file_path}")
        
        
    

                       

