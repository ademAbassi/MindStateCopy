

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
from ai.src.agents.govflow.db.db_utils import save_raw_document, save_analysis, save_analysis_task
from ai.src.agents.govflow.db.db_utils import save_ventes_normalisees,save_achats_normalises,save_is_mensuel,save_is_annuel,save_cross_mensuel
from ai.src.data.db import engine
from typing import Optional, Tuple, Dict, Any, List

from ai.src.clients.object.minio_storage import list_objects

load_dotenv(dotenv_path=Path(__file__).resolve().parents[4] / ".env")
from ai.src.clients.object.minio_storage import get_presigned_url


    
    

class GovFlowAgentService:

    # def __init__(self):
    #     self.extractor = ExtractionService()
    #     self.llm = llm_service
    #     self.tax_service = CrossTableService()
    #     self.file_service = GovflowFileService()
        
    def __init__(self, session_id: str):
        self.extractor = ExtractionService()
        self.llm = llm_service
        self.tax_service = CrossTableService()
        self.file_service = GovflowFileService()
        self.session_id = session_id 
        self.raw_text = None  
        self.current_document_id = None  
        


    
    def get_presigned_url(self, object_name: str) -> str:
            """
            Cette méthode génère un lien pré-signé pour accéder à un fichier dans MinIO.
            """
            bucket_name = "mindstate"  # Nom du bucket dans MinIO
            return get_presigned_url(bucket_name, object_name, expires_in=3600)  # Lien valide pendant 1 heure
    
        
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
        """
        Upload plusieurs fichiers achats:
        - extract
        - classify + normalize (LLM)
        - save DB achats_normalises
        - upload original + normalized vers MinIO Fiscal & Accounting/achats
        """
        results = []
        achats_folder = "Fiscal & Accounting/achats"

        for file_path in file_paths:
            try:
                extracted = self.extractor.extract_text(file_path)
                raw_text = json.dumps(extracted, ensure_ascii=False) if isinstance(extracted, dict) else str(extracted)

                document_id = save_raw_document(file_path, raw_text)

                # classification
                cls_prompt = Prompt.classify_document(raw_text)
                classification = self.llm.call_llm_json(cls_prompt)
                dept = self._normalize_department(classification.get("relevant_department"))

                # normalisation fiscale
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

                results.append({
                    "file": os.path.basename(file_path),
                    "status": "uploaded",
                    "document_id": document_id,
                    "file_type": "achats",
                    "file_url_original": up_orig_url,
                    "file_url_normalized": up_norm_url
                })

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
    
    
    # FISCAL ROUTE
    # ======================================================
    # def handle_fiscal_accounting(self, file_path: str, raw_text):
    #     """
    #     If relevant_department == Fiscal & Accounting:
    #     - detect if file contains a fiscal table
    #     - normalize via LLM
    #     - save normalized XLSX
    #     """
    #     ext = Path(file_path).suffix.lower()

    #     # A) Excel / CSV => we already have CSV raw_text
    #     if ext in [".xlsx", ".xls", ".csv"]:
    #         table_text = str(raw_text)

    #     # B) PDF / DOCX / TXT => try to find tabular segments
    #     else:
    #         # for now, send full text to LLM and let it decide
    #         table_text = str(raw_text)

    #     file_type, df_norm = self.tax_service.llm_detect_and_normalize_from_text(table_text)

    #     if file_type == "none" or df_norm.empty:
    #         return {
    #             "file_type": "none",
    #             "normalized_columns": [],
    #             "row_count": 0,
    #             "normalized_file_path": None,
    #             "normalized_preview": []
    #         }

    #     base, _ = os.path.splitext(file_path)
    #     normalized_path = f"{base}__normalized_{file_type}.xlsx"
    #     df_norm.to_excel(normalized_path, index=False)

    #     return {
    #         "file_type": file_type,
    #         "normalized_columns": list(df_norm.columns),
    #         "row_count": int(len(df_norm)),
    #         "normalized_file_path": normalized_path,
    #         "normalized_preview": df_norm.head(20).to_dict(orient="records")
    #     }
    
    # NEW: Upload multiple achats files pipeline
    def upload_achats_files(self, file_paths: List[str]) -> Dict[str, Any]:
        """
        Upload plusieurs fichiers ACHATS:
        - extract
        - classify + normalize (LLM)
        - save DB achats_normalises
        - upload original + normalized vers MinIO Fiscal & Accounting/achats
        """
        results = []
        achats_target_folder = "Fiscal & Accounting/achats"

        for file_path in file_paths:
            try:
                print(f"\n[GovFlowAgent] Upload achats file: {file_path}")

                extracted = self.extractor.extract_text(file_path)
                raw_text = json.dumps(extracted, ensure_ascii=False) if isinstance(extracted, dict) else extracted

                # 1) save_raw_document
                document_id = save_raw_document(file_path, str(raw_text))

                # 2) Classification
                cls_prompt = Prompt.classify_document(str(raw_text))
                classification = self.llm.call_llm_json(cls_prompt)
                dept = self._normalize_department(classification.get("relevant_department"))

                normalized_info = None

                # 3) Normalisation fiscale uniquement si Fiscal & Accounting
                if dept == "Fiscal & Accounting":
                    table_text = extracted if isinstance(extracted, str) else str(raw_text)
                    file_type, df_norm = self.tax_service.llm_detect_and_normalize(table_text)

                    if file_type != "none" and df_norm is not None and not df_norm.empty:
                        if file_type != "achats":
                            results.append({
                                "file": os.path.basename(file_path),
                                "document_id": document_id,
                                "status": "skipped",
                                "reason": f"Type fiscal détecté = {file_type}, pas achats."
                            })
                            continue

                        # 3bis) sauvegarde dans achats_normalises
                        self._save_fiscal_table_to_db(document_id, "achats", df_norm)

                        base, _ = os.path.splitext(file_path)
                        normalized_path = f"{base}__normalized_achats.xlsx"
                        df_norm.to_excel(normalized_path, index=False)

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
                    continue

                # 4) Upload original + normalisé vers MinIO
                up_orig = self.file_service.upload_to_storage(
                    file_path, department=achats_target_folder
                )

                up_norm = self.file_service.upload_to_storage(
                    normalized_info["normalized_file_path"],
                    department=achats_target_folder
                )

                # 5) Préparation du payload pour document_analysis
                analysis_payload = {
                    "type_document": classification.get("type_document"),
                    "auteur": classification.get("author"),
                    "service_concerne": dept,
                    "resume": None,
                }

                # 6) Sauvegarde dans document_analysis
                save_analysis(document_id, analysis_payload)

                results.append({
                    "file": os.path.basename(file_path),
                    "document_id": document_id,
                    "status": "uploaded",
                    # "original_url": up_orig["file_url"],
                    # "normalized_url": up_norm["file_url"],
                    "row_count": normalized_info["row_count"]
                })

            except Exception as e:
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



    # ======================================================
    #                 MAIN ANALYSIS PIPELINE
    def analyze_document(self, file_path: str):
            print(f"\n[GovFlowAgent] Analyzing file: {file_path}")

            try:
                extracted = self.extractor.extract_text(file_path)
                raw_text = extracted

                document_id = save_raw_document(file_path, str(raw_text))

                cls_prompt = Prompt.classify_document(str(raw_text))
                classification = self.llm.call_llm_json(cls_prompt)

                dept_raw = classification.get("relevant_department")
                dept = self._normalize_department(dept_raw)

                print("[Classification]", classification)
                print("[Department]", dept)

                # ---------- FISCAL ----------
                if dept == "Fiscal & Accounting":
                    fiscal_result = self.handle_fiscal_accounting(file_path, raw_text, document_id)

                    subfolder = self._fiscal_subfolder(fiscal_result.get("file_type"))
                    dept_folder = f"{dept}/{subfolder}"

                    upload_orig = self.file_service.upload_to_storage(
                        file_path, department=dept_folder
                    )

                    upload_norm = None
                    if fiscal_result.get("normalized_file_path"):
                        upload_norm = self.file_service.upload_to_storage(
                            fiscal_result["normalized_file_path"], department=dept_folder
                        )

                    analysis_data = {
                        "task": "classification",
                        "classification": classification,
                        "fiscal_table_type": fiscal_result.get("file_type"),
                        "normalized_columns": fiscal_result.get("normalized_columns"),
                        "row_count": fiscal_result.get("row_count"),
                        "minio_folder": dept_folder
                    }

                    save_analysis(document_id, analysis_data)

                    return {
                        "document_id": document_id,
                        "analysis": analysis_data,
                        "file_url_original": upload_orig["file_url"],
                        "file_url_normalized": upload_norm["file_url"] if upload_norm else None,
                        "minio_department": dept_folder,
                        "normalized_preview": fiscal_result.get("normalized_preview"),
                        "status": "completed"
                    }

                # ---------- TEXT PIPELINE ----------
                raw_text = extracted
                document_id = save_raw_document(file_path, raw_text)

                agent = ConversationalGovFlowAgent(
                    raw_text=raw_text,
                    engine=engine,
                    session_id=f"doc_{document_id}",
                    initial_classification=classification 
                )

                analysis_data = agent.run_pipeline_interactive()
                dept = self._normalize_department(analysis_data.get("service_concerne"))

                upload_response = self.file_service.upload_to_storage(
                    file_path,
                    department=dept
                )

                return {
                    "document_id": document_id,
                    "analysis": analysis_data,
                    "file_url": upload_response["file_url"],
                    "minio_department": dept,
                    "status": "completed"
                }

            except Exception as e:
                print(f"[ERROR] Analysis failed for {file_path}: {e}")
                return None


    def run_conversation_only(self, user_query: str):
            # Initialisation de l'agent conversationnel avec des valeurs appropriées
            agent = ConversationalGovFlowAgent(
                raw_text="",
                engine=engine,  
                session_id=self.session_id,
                source_file_path=None,  
                initial_classification=None  
            )

            return agent.run_conversation_only(user_query)


    # def analyze_document_task(self, file_path: str, user_query: str):
    #     print(f"\n[GovFlowAgent] Analyzing file: {file_path}")

    #     try:
    #         # 1) Extract raw text pour tout type de fichier
    #         extracted = self.extractor.extract_text(file_path)

    #         if isinstance(extracted, dict):
    #             raw_text = json.dumps(extracted, ensure_ascii=False)
    #         else:
    #             raw_text = extracted

    #         # 2) Save raw document
    #         document_id = save_raw_document(file_path, str(raw_text))
    #         self.current_document_id = document_id  # Modification: Stocker le document_id pour persistance

    #         # 3) Mise à jour du raw_text et autres dans l'agent persistant
    #         self.raw_text = raw_text  # Modification: Mettre à jour raw_text dans l'instance persistante
    #         self.conversational_agent.raw_text = raw_text  # Modification: Mettre à jour raw_text dans l'agent conversationnel
    #         self.conversational_agent.source_file_path = file_path  # Modification: Mettre à jour source_file_path dans l'agent conversationnel

    #         # 4) Classification d’abord
    #         cls_prompt = Prompt.classify_document(str(raw_text))
    #         classification = self.llm.call_llm_json(cls_prompt)
    #         dept_raw = classification.get("relevant_department")
    #         dept = self._normalize_department(dept_raw)
    #         self.conversational_agent.initial_classification = classification  # Modification: Mettre à jour la classification initiale dans l'agent persistant

    #         print("[Classification First]", classification)
    #         print("[Department]", dept)

    #         normalized_info = None

    #         # 5) Normalisation fiscale éventuelle
    #         if dept == "Fiscal & Accounting":
    #             try:
    #                 table_text = extracted if isinstance(extracted, str) else str(raw_text)
    #                 file_type, df_norm = self.tax_service.llm_detect_and_normalize(table_text)

    #                 if file_type != "none" and df_norm is not None and not df_norm.empty:
    #                     # SAVE DB via tes fonctions
    #                     self._save_fiscal_table_to_db(document_id, file_type, df_norm)

    #                     # ✅ Excel sans colonnes internes
    #                     # df_export = df_norm.drop(columns=["date_str", "year", "month"], errors="ignore")
    #                     base, _ = os.path.splitext(file_path)
    #                     normalized_path = f"{base}__normalized_{file_type}.xlsx"
    #                     df_norm.to_excel(normalized_path, index=False)

    #                     normalized_info = {
    #                         "file_type": file_type,
    #                         "normalized_file_path": normalized_path,
    #                         "normalized_columns": list(df_norm.columns),
    #                         "row_count": int(len(df_norm)),
    #                         # "normalized_preview": df_norm.head(20).to_dict(orient="records"),
    #                     }
    #             except Exception as fe:
    #                 print(f"[Fiscal Normalize] skipped (error): {fe}")
    #                 normalized_info = {
    #                     "file_type": "none",
    #                     "normalized_file_path": None,
    #                     "normalized_columns": [],
    #                     "row_count": 0,
    #                     # "normalized_preview": []
    #                 }

    #         # 6) Exécution de la tâche utilisateur (dont tax_control_task)
    #         analysis_data = self.conversational_agent.run(user_query)  # Modification: Utiliser l'agent conversationnel persistant pour exécuter la tâche

    #         print("\n📊 USER TASK RESULT:")
    #         print(json.dumps(analysis_data, indent=2, ensure_ascii=False))

    #         # 7) Si c’est un contrôle fiscal, uploader les 3 fichiers dans MinIO
    #         if analysis_data.get("task") == "tax_control_task":
    #             tax_raw = analysis_data.get("raw") or {}
    #             analysis_data["has_alert"] = bool(tax_raw.get("suspicion"))
    #             analysis_data["anomalies_count"] = int(tax_raw.get("anomalies_count", 0))
    #             if tax_raw.get("status") == "success":
    #                 try:
    #                     # chemins locaux
    #                     base_dir = os.getcwd()
    #                     global_file_name = tax_raw.get("global_file")
    #                     is_mensuel_name = tax_raw.get("is_mensuel")
    #                     is_annuel_name = tax_raw.get("is_annuel")

    #                     global_path = os.path.join(base_dir, global_file_name) if global_file_name else None
    #                     is_mensuel_path = os.path.join(base_dir, is_mensuel_name) if is_mensuel_name else None
    #                     is_annuel_path = os.path.join(base_dir, is_annuel_name) if is_annuel_name else None
    #                     try:
    #                         if os.path.exists(global_path):
    #                             df_global = pd.read_excel(global_path)
    #                             self._save_fiscal_table_to_db(document_id, "cross", df_global)

    #                         if os.path.exists(is_mensuel_path):
    #                             df_mensuel = pd.read_excel(is_mensuel_path)
    #                             self._save_fiscal_table_to_db(document_id, "is_calcule_mensuel", df_mensuel)

    #                         if os.path.exists(is_annuel_path):
    #                             df_annuel = pd.read_excel(is_annuel_path)
    #                             self._save_fiscal_table_to_db(document_id, "is_annuel", df_annuel)
    #                     except Exception as db_err:
    #                         print(f"[DB SAVE tax_control_task ERROR] {db_err}")

    #                     # dossiers MinIO cibles
    #                     dept_name = "Fiscal & Accounting"
    #                     cross_folder = f"{dept_name}/{self._fiscal_subfolder('cross')}"                  # Fiscal & Accounting/cross
    #                     is_mensuel_folder = f"{dept_name}/{self._fiscal_subfolder('is_calcule_mensuel')}" # Fiscal & Accounting/is_calcule_mensuel
    #                     is_annuel_folder = f"{dept_name}/{self._fiscal_subfolder('is_annuel')}"           # Fiscal & Accounting/is_annuel

    #                     # Upload global cross
    #                     if global_path and os.path.exists(global_path):
    #                         up_global = self.file_service.upload_to_storage(
    #                             global_path,
    #                             department=cross_folder
    #                         )
    #                         tax_raw["global_file_url"] = up_global["file_url"]

    #                     # Upload IS mensuel
    #                     if is_mensuel_path and os.path.exists(is_mensuel_path):
    #                         up_mensuel = self.file_service.upload_to_storage(
    #                             is_mensuel_path,
    #                             department=is_mensuel_folder
    #                         )
    #                         tax_raw["is_mensuel_url"] = up_mensuel["file_url"]

    #                     # Upload IS annuel
    #                     if is_annuel_path and os.path.exists(is_annuel_path):
    #                         up_annuel = self.file_service.upload_to_storage(
    #                             is_annuel_path,
    #                             department=is_annuel_folder
    #                         )
    #                         tax_raw["is_annuel_url"] = up_annuel["file_url"]

    #                     # remettre à jour dans analysis_data
    #                     analysis_data["raw"] = tax_raw

    #                 except Exception as upload_err:
    #                     print(f"[MinIO Upload ERROR] {upload_err}")

    #         # 8) Upload original (+ normalisé) comme avant
    #         dept_folder = dept
    #         if dept == "Fiscal & Accounting" and normalized_info:
    #             subfolder = self._fiscal_subfolder(normalized_info.get("file_type"))
    #             dept_folder = f"{dept}/{subfolder}"

    #         upload_orig = self.file_service.upload_to_storage(
    #             file_path,
    #             department=dept_folder
    #         )

    #         upload_norm_url = None
    #         if normalized_info and normalized_info.get("normalized_file_path"):
    #             upload_norm = self.file_service.upload_to_storage(
    #                 normalized_info["normalized_file_path"],
    #                 department=dept_folder
    #             )
    #             upload_norm_url = upload_norm["file_url"]

    #         # ======================================================
    #         # ✅ SAVE in document_analysis (IMPORTANT FIX)
    #         # ======================================================
    #         payload = {
    #             "type_document": classification.get("type_document"),
    #             "auteur": classification.get("author"),
    #             "service_concerne": classification.get("relevant_department"),
    #             "resume": None,
    #         }

    #         task = analysis_data.get("task")
    #         if task == "summary":
    #             raw_sum = analysis_data.get("raw") or {}
    #             payload["resume"] = raw_sum.get("global_summary") or analysis_data.get("result")

    #         elif task == "classification":
    #             payload["resume"] = analysis_data.get("raw") or classification

    #         elif task == "tax_control_task":
    #             payload["resume"] = analysis_data.get("result")

    #         else:
    #             payload["resume"] = analysis_data.get("result")

    #         save_analysis(document_id, payload)

    #         return {
    #             "document_id": document_id,
    #             "analysis_data": analysis_data,
    #             "initial_classification": classification,
    #             "fiscal_normalization": normalized_info,
    #             "file_url_original": upload_orig["file_url"],
    #             "file_url_normalized": upload_norm_url,
    #             "minio_department": dept,
    #             "status": "completed"
    #         }

    #     except Exception as e:
    #         print(f"[ERROR] Analysis failed for {file_path}: {e}")
    #         return None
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

            # 3) Classification d’abord
            cls_prompt = Prompt.classify_document(str(raw_text))
            classification = self.llm.call_llm_json(cls_prompt)
            dept_raw = classification.get("relevant_department")
            dept = self._normalize_department(dept_raw)

            print("[Classification First]", classification)
            print("[Department]", dept)

            normalized_info = None

            # 4) Normalisation fiscale éventuelle
            if dept == "Fiscal & Accounting":
                try:
                    table_text = extracted if isinstance(extracted, str) else str(raw_text)
                    file_type, df_norm = self.tax_service.llm_detect_and_normalize(table_text)

                    if file_type != "none" and df_norm is not None and not df_norm.empty:
                        # SAVE DB via tes fonctions
                        self._save_fiscal_table_to_db(document_id, file_type, df_norm)

                        # ✅ Excel sans colonnes internes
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
                initial_classification=classification   
            )
            

            print("user_query", user_query)
            
            analysis_data = agent.run(user_query)

            print("\n📊 USER TASK RESULT:")
            print(json.dumps(analysis_data, indent=2, ensure_ascii=False))

            # 6) Si c’est un contrôle fiscal, uploader les 3 fichiers dans MinIO
            if analysis_data.get("task") == "tax_control_task":
                tax_raw = analysis_data.get("raw") or {}
                analysis_data["has_alert"] = bool(tax_raw.get("suspicion"))
                analysis_data["anomalies_count"] = int(tax_raw.get("anomalies_count", 0))
                if tax_raw.get("status") == "success":
                    try:
                        # chemins locaux
                        base_dir = os.getcwd()
                        global_file_name = tax_raw.get("global_file")
                        is_mensuel_name = tax_raw.get("is_mensuel")
                        is_annuel_name = tax_raw.get("is_annuel")

                        global_path = os.path.join(base_dir, global_file_name) if global_file_name else None
                        is_mensuel_path = os.path.join(base_dir, is_mensuel_name) if is_mensuel_name else None
                        is_annuel_path = os.path.join(base_dir, is_annuel_name) if is_annuel_name else None
                        try:
                            if os.path.exists(global_path):
                                df_global = pd.read_excel(global_path)
                                self._save_fiscal_table_to_db(document_id, "cross", df_global)

                            if os.path.exists(is_mensuel_path):
                                df_mensuel = pd.read_excel(is_mensuel_path)
                                self._save_fiscal_table_to_db(document_id, "is_calcule_mensuel", df_mensuel)

                            if os.path.exists(is_annuel_path):
                                df_annuel = pd.read_excel(is_annuel_path)
                                self._save_fiscal_table_to_db(document_id, "is_annuel", df_annuel)
                        except Exception as db_err:
                            print(f"[DB SAVE tax_control_task ERROR] {db_err}")

                        # dossiers MinIO cibles
                        dept_name = "Fiscal & Accounting"
                        cross_folder = f"{dept_name}/{self._fiscal_subfolder('cross')}"                  # Fiscal & Accounting/cross
                        is_mensuel_folder = f"{dept_name}/{self._fiscal_subfolder('is_calcule_mensuel')}" # Fiscal & Accounting/is_calcule_mensuel
                        is_annuel_folder = f"{dept_name}/{self._fiscal_subfolder('is_annuel')}"           # Fiscal & Accounting/is_annuel

                        # Upload global cross
                        if global_path and os.path.exists(global_path):
                            up_global = self.file_service.upload_to_storage(
                                global_path,
                                department=cross_folder
                            )
                            tax_raw["global_file_url"] = up_global["file_url"]

                        # Upload IS mensuel
                        if is_mensuel_path and os.path.exists(is_mensuel_path):
                            up_mensuel = self.file_service.upload_to_storage(
                                is_mensuel_path,
                                department=is_mensuel_folder
                            )
                            tax_raw["is_mensuel_url"] = up_mensuel["file_url"]

                        # Upload IS annuel
                        if is_annuel_path and os.path.exists(is_annuel_path):
                            up_annuel = self.file_service.upload_to_storage(
                                is_annuel_path,
                                department=is_annuel_folder
                            )
                            tax_raw["is_annuel_url"] = up_annuel["file_url"]

                        # remettre à jour dans analysis_data
                        analysis_data["raw"] = tax_raw

                    except Exception as upload_err:
                        print(f"[MinIO Upload ERROR] {upload_err}")

            # 6) Upload original (+ normalisé) comme avant
            dept_folder = dept
            if dept == "Fiscal & Accounting" and normalized_info:
                subfolder = self._fiscal_subfolder(normalized_info.get("file_type"))
                dept_folder = f"{dept}/{subfolder}"

            upload_orig = self.file_service.upload_to_storage(
                file_path,
                department=dept_folder
            )

            upload_norm_url = None
            if normalized_info and normalized_info.get("normalized_file_path"):
                upload_norm = self.file_service.upload_to_storage(
                    normalized_info["normalized_file_path"],
                    department=dept_folder
                )
                upload_norm_url = upload_norm["file_url"]

            # ======================================================
            # ✅ SAVE in document_analysis (IMPORTANT FIX)
            # ======================================================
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
                

            elif task == "classification":
                payload["resume"] = analysis_data.get("raw") or classification

            elif task == "tax_control_task":
                payload["resume"] = analysis_data.get("result")
                
            else:
                payload["resume"] = analysis_data.get("result")
                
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



# ======================================================
#                     MAIN EXECUTION
# ======================================================
# if __name__ == "__main__":
#     agent_service = GovFlowAgentService()
#     file_path = input("Chemin du fichier à analyser : ").strip().strip('"')

#     if not os.path.exists(file_path):
#         print(f"[File not found] {file_path}")
#         raise SystemExit(1)

#     user_query = "Perform a fiscal control on this sales file and compare it with the purchases folder"
#     result = agent_service.analyze_document_task(file_path, user_query)

#     if result:
#         print(json.dumps(result, indent=2, ensure_ascii=False))

