

import os
import json
import re
from pathlib import Path
from ai.src.agents.govflow.prompts import Prompt
from dotenv import load_dotenv
import pandas as pd
from ai.src.agents.govflow.services.conversational_agent import ConversationalGovFlowAgent
from ai.src.agents.govflow.services.cross_table_service import CrossTableService
from ai.src.agents.govflow.services.extraction_service import ExtractionService
from ai.src.agents.govflow.services.llm_service import llm_service
from ai.src.agents.govflow.services.file_service import GovflowFileService
from ai.src.agents.govflow.db.db_utils import save_raw_document, save_analysis, save_analysis_task
from ai.src.agents.govflow.db.db_utils import save_ventes_normalisees,save_achats_normalises,save_is_mensuel,save_is_annuel,save_cross_mensuel


from ai.src.data.db import engine

load_dotenv(dotenv_path=Path(__file__).resolve().parents[4] / ".env")


class GovFlowAgentService:

    def __init__(self):
        self.extractor = ExtractionService()
        self.llm = llm_service
        self.tax_service = CrossTableService()
        self.file_service = GovflowFileService()
        
        
    def _fiscal_subfolder(self, file_type: str) -> str:
        ft = (file_type or "other").lower().strip()
        mapping = {
            "achats": "achats",
            "ventes": "ventes",
            "cross": "cross",
            "is_calcule_mensuel": "is_calcule_mensuel",
            "is_annuel": "is_annuel",
        }
        return mapping.get(ft, "other")
    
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


    def _clean_json_output(self, raw_output: str):
        try:
            match = re.search(r"\{.*\}", raw_output, re.DOTALL)
            cleaned = match.group(0) if match else raw_output
            cleaned = cleaned.replace("```json", "").replace("```", "").strip()
            return json.loads(cleaned)
        except Exception as e:
            print("[PARSE ERROR] Raw LLM output was:")
            print(raw_output)
            raise e


    def _normalize_department(self, dept: str) -> str:
        """
        Force dept à être exactement:
        Administrative | Fiscal & Accounting | HR | Other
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
    def handle_fiscal_accounting(self, file_path: str, raw_text):
        """
        If relevant_department == Fiscal & Accounting:
        - detect if file contains a fiscal table
        - normalize via LLM
        - save normalized XLSX
        """
        ext = Path(file_path).suffix.lower()

        # A) Excel / CSV => we already have CSV raw_text
        if ext in [".xlsx", ".xls", ".csv"]:
            table_text = str(raw_text)

        # B) PDF / DOCX / TXT => try to find tabular segments
        else:
            # for now, send full text to LLM and let it decide
            table_text = str(raw_text)

        file_type, df_norm = self.tax_service.llm_detect_and_normalize_from_text(table_text)

        if file_type == "none" or df_norm.empty:
            return {
                "file_type": "none",
                "normalized_columns": [],
                "row_count": 0,
                "normalized_file_path": None,
                "normalized_preview": []
            }

        base, _ = os.path.splitext(file_path)
        normalized_path = f"{base}__normalized_{file_type}.xlsx"
        df_norm.to_excel(normalized_path, index=False)

        return {
            "file_type": file_type,
            "normalized_columns": list(df_norm.columns),
            "row_count": int(len(df_norm)),
            "normalized_file_path": normalized_path,
            "normalized_preview": df_norm.head(20).to_dict(orient="records")
        }



    # ======================================================
    #                 MAIN ANALYSIS PIPELINE
    def analyze_document(self, file_path: str):
        print(f"\n[GovFlowAgent] Analyzing file: {file_path}")

        try:
            # 1. Extract raw text or normalized JSON depending on file type
            extracted = self.extractor.extract_text(file_path)
            raw_text = extracted
            document_id = save_raw_document(file_path, str(raw_text)[:20000])
            # 2) ALWAYS start with classification task
            cls_prompt = Prompt.classify_document(str(raw_text))
            classification = self.llm.call_llm_json(cls_prompt)

            dept_raw = classification.get("relevant_department")
            dept = self._normalize_department(dept_raw)

            print("[Classification]", classification)
            print("[Department]", dept)
            
            
            
            # CASE A: TABULAR FILE (Excel/CSV) → LLM already normalized
            # ======================================================
            if dept == "Fiscal & Accounting":
                fiscal_result = self.handle_fiscal_accounting(file_path, raw_text)

                # 🔥 choose fiscal subfolder based on file_type
                subfolder = self._fiscal_subfolder(fiscal_result.get("file_type"))
                dept_folder = f"{dept}/{subfolder}"  # ex: Fiscal & Accounting/achats

                # upload original + normalized into dept/subfolder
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
            # if isinstance(extracted, dict) and "file_type" in extracted:
            #     file_type = extracted.get("file_type", "other")
            #     rows = extracted.get("rows", [])

            #     df_norm = pd.DataFrame(rows)

            #     # Save a preview as raw_document
            #     preview_text = df_norm.head(50).to_csv(index=False) if not df_norm.empty else ""
            #     document_id = save_raw_document(file_path, preview_text)

            #     # Save analysis
            #     analysis_data = {
            #         "task": "llm_tabular_normalization",
            #         "file_type": file_type,
            #         "normalized_columns": list(df_norm.columns),
            #         "row_count": int(len(df_norm))
            #     }
            #     save_analysis(document_id, analysis_data)

            #     # Save normalized file locally
            #     base, _ = os.path.splitext(file_path)
            #     normalized_path = f"{base}__normalized_{file_type}.xlsx"
            #     if not df_norm.empty:
            #         df_norm.to_excel(normalized_path, index=False)
            #     else:
            #         # create empty file with headers if possible
            #         pd.DataFrame(columns=df_norm.columns).to_excel(normalized_path, index=False)

            #     # Upload original + normalized to MinIO under Fiscal & Accounting
            #     upload_orig = self.file_service.upload_to_storage(
            #         file_path,
            #         department="Fiscal & Accounting"
            #     )
            #     upload_norm = self.file_service.upload_to_storage(
            #         normalized_path,
            #         department="Fiscal & Accounting"
            #     )

            #     print(f"[Upload] Original uploaded: {upload_orig['file_url']}")
            #     print(f"[Upload] Normalized uploaded: {upload_norm['file_url']}")

            #     return {
            #         "document_id": document_id,
            #         "analysis": analysis_data,
            #         "file_type": file_type,
            #         "file_url_original": upload_orig["file_url"],
            #         "file_url_normalized": upload_norm["file_url"],
            #         "minio_department": "Fiscal & Accounting",
            #         "normalized_preview": df_norm.head(20).to_dict(orient="records"),
            #         "status": "completed"
            #     }
            # CASE B: TEXT FILE (PDF/DOCX/TXT) → old pipeline
            # ======================================================
            raw_text = extracted  # string

            # 2. Save raw document
            document_id = save_raw_document(file_path, raw_text)

            # 3. Create conversational agent
            agent = ConversationalGovFlowAgent(
                raw_text=raw_text,
                engine=engine,
                session_id=f"doc_{document_id}"
            )

            # 4. Run interactive pipeline (classification inside)
            analysis_data = agent.run_pipeline_interactive()

            print("\n FINAL PROPOSED ANALYSIS:")
            print(json.dumps(analysis_data, indent=2, ensure_ascii=False))

            # 5. Normalize department
            dept = self._normalize_department(analysis_data.get("service_concerne"))

            # 6. Upload to MinIO in correct folder
            upload_response = self.file_service.upload_to_storage(
                file_path,
                department=dept
            )
            file_url = upload_response["file_url"]

            print(f"[Upload] File uploaded to MinIO in '{dept}': {file_url}")

            return {
                "document_id": document_id,
                "analysis": analysis_data,
                "file_url": file_url,
                "minio_department": dept,
                "status": "completed"
            }

        except Exception as e:
            print(f"[ERROR] Analysis failed for {file_path}: {e}")
            return None

            
            
            
            
            
            
            
            
            #######################################
            
            # 1. Upload to MinIO
        #     upload_response = self.file_service.upload_to_storage(file_path)
        #     file_url = upload_response["file_url"]
        #     print(f"[Upload] File uploaded to MinIO: {file_url}")

           
        #     # 2. Extract raw text
        #     raw_text = self.extractor.extract_text(file_path)
        #     # print("raw_text", raw_text)

            
        #     # 3. Save raw document (but NOT analysis)
        #     document_id = save_raw_document(file_path, raw_text)

            
        #     # 4. Create agent with SQL memory + raw_text
        #     agent = ConversationalGovFlowAgent(
        #         raw_text=raw_text,
        #         engine=engine,
        #         session_id=f"doc_{document_id}"
        #     )

            
        #     # 5. Interactive pipeline 
            
        #     analysis_data = agent.run_pipeline_interactive()

        #     print("\n📊 FINAL PROPOSED ANALYSIS:")
        #     print(json.dumps(analysis_data, indent=2, ensure_ascii=False))

        #     # ----------------------------------------------------
        #     # 6. Confirmation to save
        

        #     return {
        #         "document_id": document_id,
        #         "analysis": analysis_data,
        #         "status": "completed"
        #     }

        # except Exception as e:
        #     print(f"[ERROR] Analysis failed for {file_path}: {e}")
        #     return None
    
    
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
            document_id = save_raw_document(file_path, str(raw_text)[:20000])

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
                    file_type, df_norm = self.tax_service.llm_detect_and_normalize_from_text(table_text)

                    if file_type != "none" and df_norm is not None and not df_norm.empty:
                        base, _ = os.path.splitext(file_path)
                        normalized_path = f"{base}__normalized_{file_type}.xlsx"
                        df_norm.to_excel(normalized_path, index=False)

                        normalized_info = {
                            "file_type": file_type,
                            "normalized_file_path": normalized_path,
                            "normalized_columns": list(df_norm.columns),
                            "row_count": int(len(df_norm)),
                            "normalized_preview": df_norm.head(20).to_dict(orient="records"),
                        }

                        print(f"[Fiscal Normalize] Type={file_type} saved => {normalized_path}")

                except Exception as fe:
                    print(f"[Fiscal Normalize] skipped (error): {fe}")
                    normalized_info = {
                        "file_type": "none",
                        "normalized_file_path": None,
                        "normalized_columns": [],
                        "row_count": 0,
                        "normalized_preview": []
                    }

            # 5) Exécution de la tâche utilisateur (dont tax_control_task)
            agent = ConversationalGovFlowAgent(
                raw_text=str(raw_text),
                engine=engine,
                session_id=f"doc_{document_id}",
                source_file_path=file_path
            )

            print("user_query", user_query)
            analysis_data = agent.run(user_query)

            print("\n📊 USER TASK RESULT:")
            print(json.dumps(analysis_data, indent=2, ensure_ascii=False))

            # 🎯 5bis) Si c’est un contrôle fiscal, uploader les 3 fichiers dans MinIO
            if analysis_data.get("task") == "tax_control_task":
                tax_raw = analysis_data.get("raw") or {}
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

            # 7) Save analysis task
            final_analysis_to_save = {
                "initial_classification": classification,
                "user_task_output": analysis_data,
                "fiscal_normalization": normalized_info
            }
            save_analysis_task(document_id, final_analysis_to_save)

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

    
    # Analyzes the document based on the task given by the user.
    # def analyze_document_task(self, file_path: str, user_query: str):
    #     print(f"\n[GovFlowAgent] Analyzing file: {file_path}")

    #     try:
    #          # 1. Extract raw text or normalized JSON depending on file type
    #         extracted = self.extractor.extract_text(file_path)
    #         document_id = save_raw_document(file_path, str(raw_text)[:20000])
    #         raw_text = extracted
    #         # 2) ALWAYS start with classification task
    #         cls_prompt = Prompt.classify_document(str(raw_text))
    #         classification = self.llm.call_llm_json(cls_prompt)

    #         dept_raw = classification.get("relevant_department")
    #         dept = self._normalize_department(dept_raw)

    #         print("[Classification]", classification)
    #         print("[Department]", dept)
            
            
            
    #         normalized_info = None  # will store fiscal normalization results if any

    #         # ======================================================
    #         # 4) If Fiscal & Accounting => detect/normalize fiscal tables
    #         # ======================================================
            
    #         if dept == "Fiscal & Accounting":
    #             try:
    #                 # We send table-like text to LLM fiscal detector
    #                 # - For Excel/CSV, extracted is already CSV text (or dict->json), so:
    #                 #   use "extracted" if it's string, else fallback to raw_text.
    #                 table_text = extracted if isinstance(extracted, str) else str(raw_text)

    #                 file_type, df_norm = self.tax_service.llm_detect_and_normalize_from_text(table_text)

    #                 if file_type != "none" and df_norm is not None and not df_norm.empty:
    #                     base, _ = os.path.splitext(file_path)
    #                     normalized_path = f"{base}__normalized_{file_type}.xlsx"
    #                     df_norm.to_excel(normalized_path, index=False)

    #                     normalized_info = {
    #                         "file_type": file_type,
    #                         "normalized_file_path": normalized_path,
    #                         "normalized_columns": list(df_norm.columns),
    #                         "row_count": int(len(df_norm)),
    #                         "normalized_preview": df_norm.head(20).to_dict(orient="records"),
    #                     }
                        
                        
                     

    #                     print(f"[Fiscal Normalize] Type={file_type} saved => {normalized_path}")

    #             except Exception as fe:
    #                 print(f"[Fiscal Normalize] skipped (error): {fe}")
    #                 normalized_info = {
    #                     "file_type": "none",
    #                     "normalized_file_path": None,
    #                     "normalized_columns": [],
    #                     "row_count": 0,
    #                     "normalized_preview": []
    #                 }

            # If tabular → already normalized by LLM
            # if isinstance(extracted, dict) and "file_type" in extracted:
            #     file_type = extracted.get("file_type", "other")
            #     rows = extracted.get("rows", [])
            #     df_norm = pd.DataFrame(rows)

            #     preview_text = df_norm.head(50).to_csv(index=False) if not df_norm.empty else ""
            #     document_id = save_raw_document(file_path, preview_text)

            #     analysis_data = {
            #         "task": "llm_tabular_normalization",
            #         "file_type": file_type,
            #         "normalized_columns": list(df_norm.columns),
            #         "row_count": int(len(df_norm))
            #     }
            #     save_analysis_task(document_id, analysis_data)

            #     base, _ = os.path.splitext(file_path)
            #     normalized_path = f"{base}__normalized_{file_type}.xlsx"
            #     if not df_norm.empty:
            #         df_norm.to_excel(normalized_path, index=False)
            #     else:
            #         pd.DataFrame(columns=df_norm.columns).to_excel(normalized_path, index=False)

            #     upload_orig = self.file_service.upload_to_storage(
            #         file_path,
            #         department="Fiscal & Accounting"
            #     )
            #     upload_norm = self.file_service.upload_to_storage(
            #         normalized_path,
            #         department="Fiscal & Accounting"
            #     )

            #     return {
            #         "document_id": document_id,
            #         "analysis_data": analysis_data,
            #         "file_url_original": upload_orig["file_url"],
            #         "file_url_normalized": upload_norm["file_url"],
            #         "minio_department": "Fiscal & Accounting",
            #         "normalized_preview": df_norm.head(20).to_dict(orient="records"),
            #         "status": "completed"
            #     }

            # Else classic text pipeline
        #     raw_text = extracted
        #     agent = ConversationalGovFlowAgent(
        #         raw_text=str(raw_text),
        #         engine=engine,
        #         session_id=f"doc_{document_id}"
        #     )

        #     print("user_query", user_query)
        #     analysis_data = agent.run(user_query)

        #     print("\n📊 USER TASK RESULT:")
        #     print(json.dumps(analysis_data, indent=2, ensure_ascii=False))

        #     # ======================================================
        #     # 6) Upload original (+ normalized if fiscal)
        #     # ======================================================
        #     upload_orig = self.file_service.upload_to_storage(
        #         file_path,
        #         department=dept
        #     )

        #     upload_norm_url = None
        #     if normalized_info and normalized_info.get("normalized_file_path"):
        #         upload_norm = self.file_service.upload_to_storage(
        #             normalized_info["normalized_file_path"],
        #             department=dept
        #         )
        #         upload_norm_url = upload_norm["file_url"]

        #     # ======================================================
        #     # 7) Save analysis task (classification + task + fiscal data)
        #     # ======================================================
        #     final_analysis_to_save = {
        #         "initial_classification": classification,
        #         "user_task_output": analysis_data,
        #         "fiscal_normalization": normalized_info
        #     }
        #     save_analysis_task(document_id, final_analysis_to_save)

        #     return {
        #         "document_id": document_id,
        #         "analysis_data": analysis_data,
        #         "initial_classification": classification,
        #         "fiscal_normalization": normalized_info,
        #         "file_url_original": upload_orig["file_url"],
        #         "file_url_normalized": upload_norm_url,
        #         "minio_department": dept,
        #         "status": "completed"
        #     }

        # except Exception as e:
        #     print(f"[ERROR] Analysis failed for {file_path}: {e}")
        #     return None
        
        
        #     raw_text = extracted

        #     document_id = save_raw_document(file_path, raw_text)

        #     agent = ConversationalGovFlowAgent(
        #         raw_text=raw_text,
        #         engine=engine,
        #         session_id=f"doc_{document_id}"
        #     )

        #     print("user_query", user_query)

        #     analysis_data = agent.run(user_query)

        #     print("\n📊 FINAL PROPOSED ANALYSIS:")
        #     print(json.dumps(analysis_data, indent=2, ensure_ascii=False))

        #     dept_raw = None
        #     if analysis_data.get("task") == "classification":
        #         dept_raw = analysis_data.get("result", {}).get("relevant_department")
        #     else:
        #         cls = self.llm.call_llm_json(Prompt.classify_document(raw_text))
        #         dept_raw = cls.get("relevant_department")

        #     dept = self._normalize_department(dept_raw)

        #     upload_response = self.file_service.upload_to_storage(
        #         file_path,
        #         department=dept
        #     )
        #     file_url = upload_response["file_url"]

        #     print(f"[Upload] File uploaded to MinIO in '{dept}': {file_url}")

        #     return {
        #         "document_id": document_id,
        #         "analysis_data": analysis_data,
        #         "file_url": file_url,
        #         "minio_department": dept,
        #         "status": "completed"
        #     }

        # except Exception as e:
        #     print(f"[ERROR] Analysis failed for {file_path}: {e}")
        #     return None
    
    # def analyze_document_task(self, file_path: str, user_query: str):
    
    #         print(f"\n[GovFlowAgent] Analyzing file: {file_path}")

    #         try:
                
    #             # 1. Upload to MinIO
                
    #             upload_response = self.file_service.upload_to_storage(file_path)
    #             file_url = upload_response["file_url"]
    #             print(f"[Upload] File uploaded to MinIO: {file_url}")

                
    #             # 2. Extract raw text
                
    #             raw_text = self.extractor.extract_text(file_path)
                
    #             # 3. Save raw document 
                
    #             document_id = save_raw_document(file_path, raw_text)

                
    #             # 4. Create agent with SQL memory + raw_text
                
    #             agent = ConversationalGovFlowAgent(
    #                 raw_text=raw_text,
    #                 engine=engine,
    #                 session_id=f"doc_{document_id}"
    #             )
                
    #             print("user_query", user_query)
                
    #             # 5. Pass the user query to the agent's run method
               
    #             analysis_data = agent.run(user_query)
                
                

    #             # Print the analysis data
    #             print("\n📊 FINAL PROPOSED ANALYSIS:")
    #             print(json.dumps(analysis_data, indent=2, ensure_ascii=False))

    #             # Return relevant data as a dictionary
    #             return {
    #                 "document_id": document_id,
    #                 "analysis_data": analysis_data,
    #                 "status": "completed"
    #             }

    #         except Exception as e:
    #             print(f"[ERROR] Analysis failed for {file_path}: {e}")
    #             return None



# ======================================================
#                     MAIN EXECUTION
# ======================================================
if __name__ == "__main__":
    agent_service = GovFlowAgentService()
    file_path = input("Chemin du fichier à analyser : ").strip().strip('"')

    if not os.path.exists(file_path):
        print(f"[File not found] {file_path}")
        raise SystemExit(1)

    user_query = "Effectue un contrôle fiscal sur ce document et compare-le avec tous les fichiers d’achats."
    result = agent_service.analyze_document_task(file_path, user_query)

    if result:
        print(json.dumps(result, indent=2, ensure_ascii=False))

# if __name__ == "__main__":
#     agent_service = GovFlowAgentService()

#     base_path = r"ai/src/agents/govflow/data/"
#     # base_path =""
#     ventes_path = input(" Chemin du fichier VENTES : ").strip().strip('"')
#     achats_dir  = input("Dossier contenant les ACHATS : ").strip().strip('"')
#     test_files = [achats_dir]
    
 
    
#     user_query = "Classify this file"
#     for name in test_files:
#         # full_path = test_files
#         full_path = os.path.join(base_path,name)

#         if os.path.exists(full_path):
#             # agent_service.analyze_document(full_path)
#             result = agent_service.analyze_document_task(full_path, user_query) 
#             #result = agent_service.analyze_document(full_path, user_query)

#             # ----------------------------------------------------
#             # 6. Confirmation to save
#             # ----------------------------------------------------
#             if result:
#                 print("\n📊 FINAL PROPOSED ANALYSIS:")
#                 print(json.dumps(result['analysis_data'], indent=2, ensure_ascii=False))
                
#                 confirm = input("\n💾 Save this analysis to the database? (yes/no): ").strip().lower()

#                 if confirm == "yes":
#                     # Save analysis to database using the returned result
#                     save_analysis_task(result['document_id'], result['analysis_data'])
#                     print("✅ Analysis saved in PostgreSQL.")
#                 else:
#                     print("❌ Analysis NOT saved.")
           
#         else:
#             print(f"[File not found] {full_path}")
            
            
# if __name__ == "__main__":
#     agent_service = GovFlowAgentService()

#     file_path = input("Chemin du fichier à analyser : ").strip().strip('"')
#     if not os.path.exists(file_path):
#         print(f"[File not found] {file_path}")
#         raise SystemExit(1)

#     result = agent_service.analyze_document(file_path)

#     if result:
#         print("\n📊 FINAL OUTPUT:")
#         print(json.dumps(result, indent=2, ensure_ascii=False))
