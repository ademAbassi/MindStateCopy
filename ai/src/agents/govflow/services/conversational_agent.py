

import json
import os
from pathlib import Path

from ai.src.agents.govflow.db.db_utils import get_iu_for_document, load_company_iu_mapping, save_analysis, save_cross_mensuel, save_is_annuel, save_is_mensuel
from ai.src.clients.object.minio_storage import list_objects
from langchain_core.messages import HumanMessage, AIMessage
from langchain_community.chat_message_histories import SQLChatMessageHistory
from typing import Optional, Dict, Any
from ai.src.agents.govflow.prompts import Prompt
from ai.src.agents.govflow.services.cross_table_service import CrossTableService
from ai.src.agents.govflow.services.llm_service import llm_service
from ai.src.agents.govflow.services.file_service import GovflowFileService
from ai.src.clients.object.minio_storage import get_presigned_url
from ai.src.agents.govflow.db.db_utils import save_analysis, save_minio_file_link
import pandas as pd

class ConversationalGovFlowAgent:
    
    
    def __init__(self, raw_text, engine, session_id: str = "default_session", source_file_path: Optional[str] = None, initial_classification: Optional[Dict[str, Any]] = None , document_id: Optional[int] = None):
        self.raw_text = raw_text
        self.llm = llm_service
        self.session_id = session_id
        self.cross_service = CrossTableService()
        self.source_file_path = source_file_path  
        self.initial_classification: Dict[str, Any] = initial_classification or {}
        self.document_id = document_id
        self.company_iu_map = load_company_iu_mapping() 

        # service fichiers MinIO (tax control, sync achats, etc.)
        self.file_service = GovflowFileService()

        # mémoire SQL
        self.chat_history = SQLChatMessageHistory(
            session_id=session_id,
            connection=engine,
            table_name="govflow_history",
        )

    def run_conversation_only(self, user_query: str):
        return self.run(user_query)
    
    
    
  
    
    def _get_taux_is_from_classification(self, default: float = 0.15) -> float:
        """
        Récupère activity_sector et taux_is depuis self.initial_classification,
        les affiche (print) pour debug, et retourne un taux IS numérique en décimal.
        """
        classification = self.initial_classification or {}

        activity_sector = classification.get("activity_sector")
        raw_rate = classification.get("taux_is")

        print(f"[DEBUG] activity_sector={activity_sector}, raw_taux_is={raw_rate}")

        taux_is = default

        try:
            if raw_rate is not None:
                # accepte 0.15, 15, "0.15", "15", "15%"
                if isinstance(raw_rate, str):
                    txt = raw_rate.replace("%", "").strip()
                    num = float(txt)
                else:
                    num = float(raw_rate)

                if num > 1:      # si 15 → 0.15
                    num = num / 100.0

                taux_is = num

        except Exception as e:
            print(f"[WARN] Failed to parse taux_is from classification, fallback {default}: {e}")
            taux_is = default

        print(f"[DEBUG] taux_is_decimal={taux_is}")
        return taux_is


    def _normalize_department(self, dept: str) -> str:
        """
        Force dept à être exactement: Administrative | Fiscal & Accounting | HR | Legal | Other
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
            "legal": "Legal",
            "juridique": "Legal",
            "other": "Other",
            "autre": "Other",
        }

        return mapping.get(d, "Other")




    
    def run(self, user_query: str):
        messages = self.chat_history.messages.copy()
        messages.append(HumanMessage(content=user_query))

        # Identify the task
        task_prompt = Prompt.classify_query(user_query, self.chat_history)
        
        task_resp = self.llm.call_llm_json(task_prompt)
        
        
        
        

                
        

        # Sécurité si task_resp n'est pas un dict
        if not isinstance(task_resp, dict):
            task_resp = {"task": "other"}

        task = task_resp.get("task", "other")

        # ---------------- TASK HANDLING ----------------
        if task == "classification":
            # Step 1 → JSON classification
            if self.initial_classification is not None:
                json_result = self.initial_classification
            else:
                cls_prompt = Prompt.classify_document(self.raw_text)
                json_result = self.llm.call_llm_json(cls_prompt)
            

            # Step 2 → Interpret JSON to natural language (same language as user_query)
            interp_prompt = Prompt.interpret_classification(
                user_query, json_result, self.chat_history
            )
            ai_response = self.llm.call_llm(interp_prompt)

            result = {
                "task": "classification",
                "result": ai_response,
                "raw": json_result
            }
            

        elif task == "summary":
            # Step 1 → JSON summary (language forced by user_query)
            sum_prompt = Prompt.summarize_document(self.raw_text, user_query)
            json_result = self.llm.call_llm_json(sum_prompt)

            # Step 2 → Use global_summary directly (no 2nd LLM)
            ai_response = json_result.get("global_summary", "")

            result = {
                "task": "summary",
                "result": ai_response,
                "raw": json_result
            }

        elif task == "tax_control_task":
            classification = self.initial_classification
            if not classification:
                cls_prompt = Prompt.classify_document(self.raw_text)
                classification = self.llm.call_llm_json(cls_prompt)
                self.initial_classification = classification

            dept_norm = self._normalize_department(
                classification.get("relevant_department")
            )

            # ---------- CAS NON FISCAL : tax_control_task NON APPLICABLE ----------
            if dept_norm != "Fiscal & Accounting":
                explain_prompt = Prompt.tax_control_not_applicable(
                    user_query=user_query,
                    classification_json=classification,
                    previous_context=self.chat_history,
                )
                ai_response = self.llm.call_llm(explain_prompt)

                tax_raw = {
                    "status": "not_applicable",
                    "reason": "Document department is not Fiscal & Accounting",
                    "normalized_department": dept_norm,
                    "classification": classification,
                }

                result = {
                    "task": "tax_control_task",
                    "result": ai_response,
                    "raw": tax_raw,
                }

            # ---------- CAS FISCAL : on lance vraiment le contrôle ----------
            else:
            
                """ 1)  tester MinIO prefix Fiscal & Accounting/achats/
                    2) Si MinIO vide -> erreur
                    3) Sinon télécharger vers local puis OK
                    """

                payload = self._extract_payload(user_query)
                
                # dossier local où on veut les fichiers achats
                achats_local_dir = payload.get(
                    "achats_dir", "ai/src/agents/govflow/data/achats"
                )

                prep = self._prepare_achats_for_tax_control(achats_local_dir)
                print("[ACHATS PREP]", prep)

                # 1) Cas ERREUR : aucun fichier d’ACHATS dispo
                if prep["status"] == "error":
                    tax_raw = {
                        "status": "error",
                        "reason": prep.get("reason", "UNKNOWN")
                    }

                    # LLM génère le message final dans la langue du user
                    explain_prompt = Prompt.tax_control_missing_achats(
                        user_query=user_query,
                        previous_context=self.chat_history
                    )
                    ai_response = self.llm.call_llm(explain_prompt)

                else:
                    # 2) Cas OK : on a des achats, on lance le contrôle fiscal normal
                    payload["achats_dir"] = prep["local_dir"]
                    ventes_path = payload.get("ventes_path") or getattr(self, "source_file_path", None)
                    company_iu = task_resp.get("company_iu")
                    if not company_iu or company_iu == "null":
                        company_name = self.cross_service.normalize_company_stem(ventes_path)
                        company_iu = self.company_iu_map.get(company_name)
                        
                    seller_iu = get_iu_for_document(self.document_id, "ventes")
                    payload["seller_iu"] = company_iu
                    tax_raw = self.task_tax_control(payload)

                    if tax_raw.get("status") == "success":
                        interp_prompt = Prompt.interpret_tax_control(
                            user_query=user_query,
                            tax_raw=tax_raw,
                            previous_context=self.chat_history
                        )
                        ai_response = self.llm.call_llm(interp_prompt)
                    else:
                        # Autre type d'erreur, tu peux ici plus tard gérer d'autres codes
                        generic_msg_prompt = Prompt.tax_control_missing_achats(
                            user_query=user_query,
                            previous_context=self.chat_history
                        )
                        ai_response = self.llm.call_llm(generic_msg_prompt)

                result = {
                    "task": "tax_control_task",
                    "result": ai_response,   
                    "raw": tax_raw          
                }
                
                
            
       
        else:
            prompt = Prompt.other_tasks(user_query, self.raw_text, self.chat_history)
            ai_response = self.llm.call(prompt)

            result = {
                "task": "other",
                "result": ai_response
            }

        # ---------------- SAVE HISTORY ----------------
        # self.chat_history.clear()
        for m in messages:
            self.chat_history.add_message(m)
        self.chat_history.add_message(AIMessage(content=str(result)))


        return result


    def _prepare_achats_for_tax_control(self, achats_local_dir: str) -> Dict[str, Any]:
        """
        Tester directement MinIO prefix Fiscal & Accounting/achats/
        - Si vide => erreur + message demandant d'uploader les achats des autres sociétés
        - Sinon => téléchargement local pour le calcul
        """
        from pathlib import Path
        Path(achats_local_dir).mkdir(parents=True, exist_ok=True)

        achats_prefix = "Fiscal & Accounting/achats/"
        achats_objects = list_objects(prefix=achats_prefix)

        if not achats_objects:
            return {
                "status": "error",
                "reason": "NO_ACHATS_IN_MINIO",
                "count": 0,
                "local_dir": achats_local_dir
            }

        # 🔹 utiliser GovflowFileService pour tout télécharger
        downloaded = self.file_service.download_department(
            department="Fiscal & Accounting/achats",
            local_dir=achats_local_dir,
        )

        return {
            "status": "ok",
            "message": f"{len(downloaded)} fichiers achats téléchargés depuis MinIO.",
            "count": len(downloaded),
            "local_dir": achats_local_dir
        }
        
    def task_tax_control(self, payload: Dict[str, Any]):
                """
                Exécute le contrôle fiscal en comparant :
                - le fichier VENTES = fichier actuellement uploadé (self.source_file_path)
                - les fichiers ACHATS = tous les fichiers présents dans un dossier local
                miroir du dossier MinIO `Fiscal & Accounting/achats`.
                """
                from datetime import datetime

                # 1) Chemin du fichier VENTES
                ventes_path = payload.get("ventes_path") or getattr(self, "source_file_path", None)

                # 2) Dossier ACHATS local (à synchroniser avec MinIO: Fiscal & Accounting/achats)
                achats_dir = payload.get("achats_dir") or "ai/src/agents/govflow/data/achats"
                

                seller_iu = payload.get("seller_iu")
                print("seller_iu dans task_tax_control:", seller_iu)

                if not ventes_path:
                    return {
                        "status": "error",
                        "message": "Aucun fichier VENTES disponible (source_file_path manquant)."
                    }

                if not os.path.exists(ventes_path):
                    return {
                        "status": "error",
                        "message": f"Le fichier VENTES n'existe pas : {ventes_path}"
                    }

                if not os.path.isdir(achats_dir):
                    return {
                        "status": "error",
                        "message": f"Le dossier ACHATS n'existe pas : {achats_dir}"
                    }
                
                

                # 3) Construire le tableau croisé global
                df_global = self.cross_service.build_cross_table_global(
                    ventes_path=ventes_path,
                    achats_dir=achats_dir,
                    seller_iu=seller_iu
                )

                # 4) IS mensuel
                df_is_mensuel = self.cross_service.build_is_calcule_with_achats_file(
                    df_global=df_global,
                    ventes_object_name=ventes_path,
                    seller_iu=seller_iu
                    # achats_dir=achats_dir
                )

                # 4.bis) récupérer le taux IS depuis la classification initiale
                taux_is = self._get_taux_is_from_classification(default=0.15)

                # 5) IS annuel
                df_is_yearly = self.cross_service.build_is_table_yearly(
                    df_monthly=df_is_mensuel,
                    taux_is=taux_is,
                    mois_retard=0
                )

                # 6) Générer des noms de fichiers UNIQUES (évite les locks sur un nom fixe)
                ventes_name = Path(ventes_path).stem          # ex: "Délice_Danone_VENTES (9)"
                slug = ventes_name.replace(" ", "_").replace("/", "_")
                ts = datetime.now().strftime("%Y%m%d_%H%M%S")

                is_mensuel_file = f"IS_Calcule_Mensuel_Final_{slug}_{ts}.xlsx"
                is_annuel_file = f"IS_Annuel_{slug}_{ts}.xlsx"

                # On entoure pour éviter les PermissionError si jamais Excel garde un fichier ouvert
                try:
                    df_is_mensuel.to_excel(is_mensuel_file, index=False)
                except PermissionError as e:
                    print(f"[WARN] PermissionError on {is_mensuel_file}: {e}")
                    is_mensuel_file = f"IS_Calcule_Mensuel_Final_{slug}_{ts}_alt.xlsx"
                    df_is_mensuel.to_excel(is_mensuel_file, index=False)

                try:
                    df_is_yearly.to_excel(is_annuel_file, index=False)
                except PermissionError as e:
                    print(f"[WARN] PermissionError on {is_annuel_file}: {e}")
                    is_annuel_file = f"IS_Annuel_{slug}_{ts}_alt.xlsx"
                    df_is_yearly.to_excel(is_annuel_file, index=False)

                # 7) Global cross (déjà exporté dans build_cross_table_global)
                ventes_name = Path(ventes_path).stem
                company_name = ventes_name.replace("_VENTES", "").replace("_ventes", "")
                global_file = f"cross_GLOBAL_MENSUEL_{ventes_name}.xlsx"

                # 8) Détection des anomalies
                anomalies_df = df_global[df_global["statut"].isin(["NON MATCH", "VENTE NON DÉCLARÉE"])].copy()

                anomalies = []
                if not anomalies_df.empty:
                    for _, r in anomalies_df.iterrows():
                        ht_v = float(r.get("ht_vente_mois", 0.0) or 0.0)
                        ht_a = float(r.get("ht_achat_mois", 0.0) or 0.0)

                        anomalies.append({
                            "year_month": str(r.get("year_month", "")),
                            "client": str(r.get("client", "")),
                            "fournisseur": str(r.get("fournisseur", "")),
                            "statut": str(r.get("statut", "")),
                            "factures_ventes": str(r.get("factures_ventes", "")),
                            "factures_achats": str(r.get("factures_achats", "")),
                            "ht_vente_mois": ht_v,
                            "ht_achat_mois": ht_a,
                            "ecart_ht": round(ht_v - ht_a, 2)
                        })

                suspicion = len(anomalies) > 0

                # 9) Résumé annuel pour le rapport
                yearly_summary = []
                if df_is_yearly is not None and not df_is_yearly.empty:
                    for _, y in df_is_yearly.iterrows():
                        yearly_summary.append({
                            "annee": int(y.get("Année")),
                            "ht_vente_declaree": float(y.get("HT Vente Déclarée", 0.0) or 0.0),
                            "ht_vente_verifiee": float(y.get("HT Vente Vérifiée", 0.0) or 0.0),
                            "ht_achat_declaree": float(y.get("HT Achat Déclarée", 0.0) or 0.0),
                            "is_calcule": float(y.get("IS Calculé", 0.0) or 0.0),
                            "is_declare": float(y.get("IS Déclaré", 0.0) or 0.0),
                            "ecart_is": float(y.get("Écart IS", 0.0) or 0.0),
                            "is_du": float(y.get("IS dû", 0.0) or 0.0),
                            "penalites": float(y.get("Pénalités", 0.0) or 0.0),
                            "majoration": float(y.get("Majoration", 0.0) or 0.0),
                            "total_a_payer": float(y.get("Total à payer", 0.0) or 0.0),
                        })
                        
               

                
                return_dict = {
                    "status": "success",
                    "company_name": company_name,
                    "global_file": global_file,
                    "is_mensuel": is_mensuel_file,
                    "is_annuel": is_annuel_file,
                    "anomalies_count": len(anomalies),
                    "suspicion": suspicion
                }

                if self.document_id:
                    dept_name = "Fiscal & Accounting"
                    cross_folder = f"{dept_name}/cross"
                    is_mensuel_folder = f"{dept_name}/is_calcule_mensuel"
                    is_annuel_folder = f"{dept_name}/is_annuel"

                    # global cross
                    if os.path.exists(global_file):
                        df_global = pd.read_excel(global_file)
                        save_cross_mensuel(self.document_id, df_global)
                        up_global = self.file_service.upload_to_storage(
                            global_file, department=cross_folder
                        )
                        return_dict["global_file"] = up_global["file_url"]
                        save_minio_file_link(self.document_id, "cross", up_global["file_url"])

                    # is mensuel
                    if os.path.exists(is_mensuel_file):
                        df_mensuel = pd.read_excel(is_mensuel_file)
                        save_is_mensuel(self.document_id, df_mensuel)
                        up_mensuel = self.file_service.upload_to_storage(
                            is_mensuel_file, department=is_mensuel_folder
                        )
                        return_dict["is_mensuel"] = up_mensuel["file_url"]
                        save_minio_file_link(self.document_id, "is_calcule_mensuel", up_mensuel["file_url"])

                    # is annuel
                    if os.path.exists(is_annuel_file):
                        df_annuel = pd.read_excel(is_annuel_file)
                        save_is_annuel(self.document_id, df_annuel)
                        up_annuel = self.file_service.upload_to_storage(
                            is_annuel_file, department=is_annuel_folder
                        )
                        return_dict["is_annuel"] = up_annuel["file_url"]
                        save_minio_file_link(self.document_id, "is_annuel", up_annuel["file_url"])
                
                for temp_file in [global_file, is_mensuel_file, is_annuel_file]:
                    if os.path.exists(temp_file):
                        os.remove(temp_file)
                        print(f"[INFO] Fichier local supprimé : {temp_file}")

                return return_dict
    

    def _extract_payload(self, text: str) -> Dict[str, Any]:
        """
        Détecte si l’utilisateur a envoyé un JSON dans sa question.
        """
        try:
            
            match = text[text.index("{") : text.rindex("}") + 1]
            print("match",match)
            return json.loads(match)
        except Exception:
            return {}

    def handle_other_tasks(self, user_query):
        """Handle any other tasks (beyond classification, key information, and summary)."""
        prompt = Prompt.other_tasks(user_query, self.raw_text, self.chat_history)
        result = self.llm.call(prompt)
        return result
    