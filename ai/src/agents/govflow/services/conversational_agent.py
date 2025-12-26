

import json
import os
from pathlib import Path

from ai.src.agents.govflow.db.db_utils import find_closest_company_matches, get_iu_for_document, is_company_iu_table_empty, load_company_iu_mapping, save_analysis, save_cross_mensuel, save_is_annuel, save_is_mensuel, save_temporary_company_iu, get_minio_url_for_document, get_ventes_minio_url_for_document, get_document_id_for_ventes_by_iu, get_company_name_by_iu
from ai.src.clients.object.minio_storage import list_objects, download_file
from langchain_core.messages import HumanMessage, AIMessage
from ai.src.agents.govflow.services.custom_chat_history import CustomChatHistory
from typing import Optional, Dict, Any
from ai.src.agents.govflow.prompts import Prompt
from ai.src.agents.govflow.services.cross_table_service import CrossTableService
from ai.src.agents.govflow.services.llm_service import llm_service
from ai.src.agents.govflow.services.file_service import GovflowFileService
from ai.src.clients.object.minio_storage import get_presigned_url
from ai.src.agents.govflow.db.db_utils import save_analysis, save_minio_file_link
import pandas as pd

class ConversationalGovFlowAgent:
    
    
    def __init__(self, raw_text, engine, session_id: str = "default_session", source_file_path: Optional[str] = None, initial_classification: Optional[Dict[str, Any]] = None , document_id: Optional[int] = None, user_id: Optional[str] = None):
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

        # Stockage temporaire pour le flux de confirmation de société
        self.pending_company_suggestion = None

        # mémoire SQL avec user_id et created_at
        self.chat_history = CustomChatHistory(
            session_id=session_id,
            connection=engine,
            table_name="govflow_history",
            user_id=user_id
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




    # ----------------- Mode conversationnel -----------------
    # def run(self, user_query: str):
    #     messages = self.chat_history.messages.copy()
    #     messages.append(HumanMessage(content=user_query))

    #     # Identify the task
    #     task_prompt = Prompt.classify_query(user_query, self.chat_history)
    #     task_resp = self.llm.call_llm_json(task_prompt)
    #     print("task_resp", task_resp)
        

    #     # Sécurité si task_resp n'est pas un dict
    #     if not isinstance(task_resp, dict):
    #         task_resp = {"task": "other"}

    #     task = task_resp.get("task", "other")

    #     # ---------------- TASK HANDLING ----------------
    #     if task == "classification":
    #         # Step 1 → JSON classification
    #         if self.initial_classification is not None:
    #             json_result = self.initial_classification
    #         else:
    #             cls_prompt = Prompt.classify_document(self.raw_text)
    #             json_result = self.llm.call_llm_json(cls_prompt)
            

    #         # Step 2 → Interpret JSON to natural language (same language as user_query)
    #         interp_prompt = Prompt.interpret_classification(
    #             user_query, json_result, self.chat_history
    #         )
    #         ai_response = self.llm.call_llm(interp_prompt)

    #         result = {
    #             "task": "classification",
    #             "result": ai_response,
    #             "raw": json_result
    #         }
            

    #     elif task == "summary":
    #         # Step 1 → JSON summary (language forced by user_query)
    #         sum_prompt = Prompt.summarize_document(self.raw_text, user_query)
    #         json_result = self.llm.call_llm_json(sum_prompt)

    #         # Step 2 → Use global_summary directly (no 2nd LLM)
    #         ai_response = json_result.get("global_summary", "")

    #         result = {
    #             "task": "summary",
    #             "result": ai_response,
    #             "raw": json_result
    #         }

    #     elif task == "tax_control_task":
    #         classification = self.initial_classification
    #         if not classification:
    #             cls_prompt = Prompt.classify_document(self.raw_text)
    #             classification = self.llm.call_llm_json(cls_prompt)
    #             self.initial_classification = classification

    #         dept_norm = self._normalize_department(
    #             classification.get("relevant_department")
    #         )

    #         # ---------- CAS NON FISCAL : tax_control_task NON APPLICABLE ----------
    #         if dept_norm != "Fiscal & Accounting":
    #             explain_prompt = Prompt.tax_control_not_applicable(
    #                 user_query=user_query,
    #                 classification_json=classification,
    #                 previous_context=self.chat_history,
    #             )
    #             ai_response = self.llm.call_llm(explain_prompt)

    #             tax_raw = {
    #                 "status": "not_applicable",
    #                 "reason": "Document department is not Fiscal & Accounting",
    #                 "normalized_department": dept_norm,
    #                 "classification": classification,
    #             }

    #             result = {
    #                 "task": "tax_control_task",
    #                 "result": ai_response,
    #                 "raw": tax_raw,
    #             }

    #         # ---------- CAS FISCAL : on lance vraiment le contrôle ----------
    #         else:
            
    #             """ 1)  tester MinIO prefix Fiscal & Accounting/achats/
    #                 2) Si MinIO vide -> erreur
    #                 3) Sinon télécharger vers local puis OK
    #                 """

    #             payload = self._extract_payload(user_query)
                
    #             # dossier local où on veut les fichiers achats
    #             achats_local_dir = payload.get(
    #                 "achats_dir", "ai/src/agents/govflow/data/achats"
    #             )

    #             prep = self._prepare_achats_for_tax_control(achats_local_dir)
    #             print("[ACHATS PREP]", prep)

    #             # 1) Cas ERREUR : aucun fichier d’ACHATS dispo
    #             if prep["status"] == "error":
    #                 tax_raw = {
    #                     "status": "error",
    #                     "reason": prep.get("reason", "UNKNOWN")
    #                 }

    #                 # LLM génère le message final dans la langue du user
    #                 explain_prompt = Prompt.tax_control_missing_achats(
    #                     user_query=user_query,
    #                     previous_context=self.chat_history
    #                 )
    #                 ai_response = self.llm.call_llm(explain_prompt)

    #             else:
    #                 # 2) Cas OK : on a des achats, on lance le contrôle fiscal normal
    #                 payload["achats_dir"] = prep["local_dir"]
    #                 tax_raw = self.task_tax_control(payload)

    #                 if tax_raw.get("status") == "success":
    #                     interp_prompt = Prompt.interpret_tax_control(
    #                         user_query=user_query,
    #                         tax_raw=tax_raw,
    #                         previous_context=self.chat_history
    #                     )
    #                     ai_response = self.llm.call_llm(interp_prompt)
    #                 else:
    #                     # Autre type d'erreur, tu peux ici plus tard gérer d'autres codes
    #                     generic_msg_prompt = Prompt.tax_control_missing_achats(
    #                         user_query=user_query,
    #                         previous_context=self.chat_history
    #                     )
    #                     ai_response = self.llm.call_llm(generic_msg_prompt)

    #             result = {
    #                 "task": "tax_control_task",
    #                 "result": ai_response,   
    #                 "raw": tax_raw          
    #             }
                
                
            
       
    #     else:
    #         prompt = Prompt.other_tasks(user_query, self.raw_text, self.chat_history)
    #         ai_response = self.llm.call(prompt)

    #         result = {
    #             "task": "other",
    #             "result": ai_response
    #         }

    #     # ---------------- SAVE HISTORY ----------------
    #     # self.chat_history.clear()
    #     for m in messages:
    #         self.chat_history.add_message(m)
    #     self.chat_history.add_message(AIMessage(content=str(result)))


    #     return result
    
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
                # [Code existant pour classification...]
                if self.initial_classification is not None:
                    json_result = self.initial_classification
                else:
                    cls_prompt = Prompt.classify_document(self.raw_text)
                    json_result = self.llm.call_llm_json(cls_prompt)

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
                # [Code existant pour summary...]
                sum_prompt = Prompt.summarize_document(self.raw_text, user_query)
                json_result = self.llm.call_llm_json(sum_prompt)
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

                # CAS NON FISCAL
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

                # CAS FISCAL
                else:
                    # VÉRIFICATION COMPANY_IU: Table vide ?
                    if is_company_iu_table_empty():
                        print("[DEBUG] company_iu table is empty - cannot proceed with tax control")
                        
                        # Générer un message multilingue expliquant comment uploader les IU
                        explain_prompt = Prompt.tax_control_missing_company_iu(
                            user_query=user_query,
                            previous_context=self.chat_history
                        )
                        ai_response = self.llm.call_llm(explain_prompt)
                        
                        result = {
                            "task": "company_iu_upload_required",
                            "result": ai_response,
                            "raw": {
                                "status": "error",
                                "reason": "COMPANY_IU_TABLE_EMPTY",
                                "message": "Please upload company IU mappings through the platform to enable tax control"
                            }
                        }
                        
                        self.chat_history.add_message(HumanMessage(content=user_query))
                        self.chat_history.add_message(AIMessage(content=str(result)))
                        return result
                    
                    # 1. Extraire IU depuis user_query
                    extracted = self._extract_iu_from_query(user_query)
                    company_iu = extracted.get("company_iu") or task_resp.get("company_iu")
                    
                    # 2. Si pas d'IU dans query, essayer depuis le nom de fichier
                    if not company_iu and self.source_file_path:
                        company_name = self.cross_service.normalize_company_stem(
                            self.source_file_path
                        )
                        company_iu = self.company_iu_map.get(company_name)
                        
                        # Si toujours pas d'IU, suggérer et attendre confirmation
                        if not company_iu:
                            suggestion = self._suggest_company_and_wait_confirmation(
                                user_query=user_query,
                                file_name=self.source_file_path,
                                partial_company_name=company_name
                            )
                            
                            if suggestion["status"] == "awaiting_confirmation":
                                result = {
                                    "task": "company_confirmation_needed",
                                    "result": suggestion["message"],
                                    "raw": {
                                        "status": "awaiting_confirmation",
                                        "suggested_company": suggestion["suggested_company"],
                                        "suggested_iu": suggestion["suggested_iu"],
                                        "all_matches": suggestion["all_matches"],
                                        # CRITIQUE: Stocker le contexte du fichier VENTES
                                        "source_file_path": self.source_file_path,
                                        "document_id": self.document_id
                                    }
                                }
                                
                                # Stocker la suggestion pour la prochaine requête
                                self.pending_company_suggestion = result["raw"]
                                
                                self.chat_history.add_message(HumanMessage(content=user_query))
                                self.chat_history.add_message(AIMessage(content=json.dumps(result, ensure_ascii=False)))
                                return result
                            
                            elif suggestion["status"] == "no_match_found":
                                error_msg = self._generate_no_match_message(
                                    user_query, self.source_file_path
                                )
                                result = {
                                    "task": "tax_control_task",
                                    "result": error_msg,
                                    "raw": {"status": "error", "reason": "NO_COMPANY_MATCH"}
                                }
                                self.chat_history.add_message(HumanMessage(content=user_query))
                                self.chat_history.add_message(AIMessage(content=str(result)))
                                return result
                    
                    # 3. Si nous avons un IU, continuer avec le contrôle fiscal
                    if company_iu:
                        payload = self._extract_payload(user_query)
                        achats_local_dir = payload.get(
                            "achats_dir", "ai/src/agents/govflow/data/achats"
                        )

                        prep = self._prepare_achats_for_tax_control(achats_local_dir)
                        print("[ACHATS PREP]", prep)

                        if prep["status"] == "error":
                            tax_raw = {
                                "status": "error",
                                "reason": prep.get("reason", "UNKNOWN")
                            }

                            explain_prompt = Prompt.tax_control_missing_achats(
                                user_query=user_query,
                                previous_context=self.chat_history
                            )
                            ai_response = self.llm.call_llm(explain_prompt)

                        else:
                            payload["achats_dir"] = prep["local_dir"]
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

            # ============ GESTION COMPANY_CONFIRMATION ============
            elif task == "company_confirmation":
                print("[DEBUG] Task detected: company_confirmation")
                
                # PRIORITÉ 1: Utiliser la suggestion stockée en session
                suggestion_context = self.pending_company_suggestion
                if suggestion_context:
                    print(f"[DEBUG] Using pending suggestion from session: {suggestion_context}")
                else:
                    # PRIORITÉ 2: Chercher dans l'historique de chat
                    print("[DEBUG] No pending suggestion, searching chat history...")
                    for msg in reversed(self.chat_history.messages):
                        if isinstance(msg, AIMessage):
                            try:
                                content = msg.content
                                if isinstance(content, str):
                                    # Essayer JSON d'abord
                                    try:
                                        content = json.loads(content)
                                    except json.JSONDecodeError:
                                        # Essayer ast.literal_eval pour les str(dict)
                                        import ast
                                        try:
                                            content = ast.literal_eval(content)
                                        except:
                                            pass
                                
                                if isinstance(content, dict):
                                    if content.get("task") == "company_confirmation_needed":
                                        suggestion_context = content.get("raw", {})
                                        print(f"[DEBUG] Found suggestion context in history: {suggestion_context}")
                                        break
                            except Exception as e:
                                print(f"[DEBUG] Error parsing message: {e}")
                                continue
                
                # Parser la réponse de l'utilisateur
                confirmation = self._parse_confirmation_response(user_query)
                print(f"[DEBUG] Parsed confirmation: {confirmation}")
                
                # EXTRACTION ALTERNATIVE : si pas d'IU dans confirmation, chercher dans user_query et task_resp
                company_iu = confirmation.get("company_iu")
                
                if not company_iu:
                    # Essayer d'extraire depuis task_resp
                    company_iu = task_resp.get("company_iu")
                    print(f"[DEBUG] IU from task_resp: {company_iu}")
                
                if not company_iu and suggestion_context:
                    # Utiliser l'IU suggéré
                    company_iu = suggestion_context.get("suggested_iu")
                    print(f"[DEBUG] Using suggested IU: {company_iu}")
                
                if not company_iu:
                    # Dernière tentative : extraction manuelle de la requête
                    import re
                    iu_match = re.search(r'\b\d{8}\b', user_query)
                    if iu_match:
                        company_iu = iu_match.group(0)
                        print(f"[DEBUG] IU extracted from query: {company_iu}")
                
                print(f"[DEBUG] Final IU to use: {company_iu}")
                
                # Si on a trouvé le contexte de suggestion, traiter la confirmation
                if suggestion_context:
                    print("[DEBUG] Processing confirmation with suggestion context")
                    
                    # CAS 1: Confirmation (Oui)
                    if confirmation.get("is_confirmation"):
                        suggested_iu = suggestion_context.get("suggested_iu")
                        print(f"[DEBUG] User confirmed. Using suggested IU: {suggested_iu}")
                        
                        if suggested_iu:
                            # CRITIQUE: Restaurer le contexte du fichier VENTES
                            self.source_file_path = suggestion_context.get("source_file_path")
                            self.document_id = suggestion_context.get("document_id")
                            print(f"[DEBUG] Restored source_file_path: {self.source_file_path}")
                            print(f"[DEBUG] Restored document_id: {self.document_id}")
                            
                            # UPDATE IU for VENTES files in database (user confirmed suggested company)
                            if self.document_id:
                                from ai.src.agents.govflow.db.db_utils import update_minio_file_link_iu
                                print(f"[DEBUG] Updating VENTES IU for document_id={self.document_id}, iu={suggested_iu}")
                                update_minio_file_link_iu(self.document_id, "ventes", suggested_iu)
                                update_minio_file_link_iu(self.document_id, "ventes_normalized", suggested_iu)
                            else:
                                print(f"[WARNING] Cannot update VENTES IU: document_id is None")
                            
                            # Nettoyer la suggestion après utilisation
                            self.pending_company_suggestion = None
                            
                            result = self._execute_tax_control_with_iu(
                                user_query=user_query,
                                company_iu=suggested_iu,
                                skip_history=False
                            )
                            return result
                    
                    # CAS 2: Rejet avec nouvel IU (Non, c'est...)
                    elif not confirmation.get("needs_clarification"):
                        new_iu = confirmation.get("company_iu") or company_iu
                        new_company = confirmation.get("company_name")
                        
                        # Nettoyer le nom si "UI" est inclus par erreur
                        if new_company and new_company.endswith(" UI"):
                            new_company = new_company[:-3].strip()
                        
                        print(f"[DEBUG] User rejected. New IU: {new_iu}, New Company: {new_company}")
                        
                        if new_iu:
                            if new_company:
                                save_temporary_company_iu(new_company, new_iu)
                            
                            # CRITIQUE: Garder le contexte du fichier VENTES uploadé
                            # L'utilisateur a uploadé UN fichier, mais veut l'utiliser pour UNE AUTRE société
                            self.source_file_path = suggestion_context.get("source_file_path")
                            self.document_id = suggestion_context.get("document_id")
                            print(f"[DEBUG] Keeping uploaded file: {self.source_file_path}")
                            print(f"[DEBUG] Using document_id: {self.document_id}")
                            
                            # UPDATE IU for VENTES files in database
                            if self.document_id:
                                from ai.src.agents.govflow.db.db_utils import update_minio_file_link_iu
                                print(f"[DEBUG] Updating VENTES IU for document_id={self.document_id}, iu={new_iu}")
                                update_minio_file_link_iu(self.document_id, "ventes", new_iu)
                                update_minio_file_link_iu(self.document_id, "ventes_normalized", new_iu)
                            else:
                                print(f"[WARNING] Cannot update VENTES IU: document_id is None")
                            
                            # Nettoyer la suggestion après utilisation
                            self.pending_company_suggestion = None
                            
                            result = self._execute_tax_control_with_iu(
                                user_query=user_query,
                                company_iu=new_iu,
                                skip_history=False
                            )
                            return result
                
                # Pas de contexte de suggestion OU IU fourni directement
                if company_iu:
                    print(f"[DEBUG] Executing with IU: {company_iu}")
                    
                    company_name = confirmation.get("company_name")
                    if company_name:
                        save_temporary_company_iu(company_name, company_iu)
                    
                    result = self._execute_tax_control_with_iu(
                        user_query=user_query,
                        company_iu=company_iu,
                        skip_history=False
                    )
                    return result
                else:
                    # Vraiment aucun IU trouvé
                    print("[DEBUG] No IU found anywhere, treating as 'other'")
                    clarification_msg = f"""
                    Je n'ai pas pu identifier l'IU de la société.
                    Veuillez fournir le nom de la société et son IU au format : "Nom Société, IU: 12345678"
                    """
                    result = {
                        "task": "other",
                        "result": clarification_msg,
                        "raw": {"status": "awaiting_iu"}
                    }

            elif task == "other":
                prompt = Prompt.other_tasks(user_query, self.raw_text, self.chat_history)
                ai_response = self.llm.call(prompt)
                result = {
                    "task": "other",
                    "result": ai_response
                }

            # ---------------- SAVE HISTORY ----------------
            for m in messages:
                self.chat_history.add_message(m)
            self.chat_history.add_message(AIMessage(content=json.dumps(result, ensure_ascii=False)))

            return result

    
    # Ajoutez cette méthode dans ConversationalGovFlowAgent

    def _handle_company_confirmation_flow(self, user_query: str, last_suggestion: dict):
        """
        Gère le flux complet de confirmation de société avec réponses naturelles.
        """
        # Parser la réponse utilisateur
        confirmation = self._parse_confirmation_response(user_query)
        
        # CAS 1: Confirmation claire
        if confirmation.get("is_confirmation") and confirmation.get("confidence") in ["high", "medium"]:
            suggested_iu = last_suggestion["suggested_iu"]
            
            # Message de confirmation avant de continuer
            ack_prompt = f"""
            The user confirmed the company suggestion.
            Detect language from: "{user_query}"
            
            Write a brief acknowledgment (1 sentence) in that language saying:
            - You're proceeding with the fiscal control for [company name]
            - Keep it natural and brief
            
            Examples:
            - French: "Très bien, je lance le contrôle fiscal pour Délice Danone."
            - English: "Great, proceeding with fiscal control for Délice Danone."
            - Arabic: "حسنًا، سأواصل المراقبة المالية لشركة Délice Danone"
            """
            
            ack_message = self.llm.call_llm(ack_prompt)
            
            # Ajouter l'acquittement à l'historique
            self.chat_history.add_message(HumanMessage(content=user_query))
            self.chat_history.add_message(AIMessage(content=ack_message))
            
            
            # Update IU for VENTES files in database (user confirmed suggested company)
            if self.document_id:
                from ai.src.agents.govflow.db.db_utils import update_minio_file_link_iu
                print(f"[DEBUG] Updating VENTES IU for document_id={self.document_id}, iu={suggested_iu}")
                update_minio_file_link_iu(self.document_id, "ventes", suggested_iu)
                update_minio_file_link_iu(self.document_id, "ventes_normalized", suggested_iu)
            else:
                print(f"[WARNING] Cannot update VENTES IU: document_id is None")
            
            # Exécuter le contrôle fiscal
            return self._execute_tax_control_with_iu(
                user_query=user_query,
                company_iu=suggested_iu,
                skip_history=True  # Déjà ajouté ci-dessus
            )
        
        # CAS 2: Rejet avec informations complètes
        elif not confirmation.get("is_confirmation") and confirmation.get("company_iu"):
            new_iu = confirmation["company_iu"]
            new_company = confirmation["company_name"]
            
            # Sauvegarder si on a le nom
            if new_company:
                save_temporary_company_iu(new_company, new_iu)
            
            
            # Update IU for VENTES files in database
            if self.document_id:
                from ai.src.agents.govflow.db.db_utils import update_minio_file_link_iu
                print(f"[DEBUG] Updating VENTES IU for document_id={self.document_id}, iu={new_iu}")
                update_minio_file_link_iu(self.document_id, "ventes", new_iu)
                update_minio_file_link_iu(self.document_id, "ventes_normalized", new_iu)
            else:
                print(f"[WARNING] Cannot update VENTES IU: document_id is None")
            
            # Message de confirmation
            company_display = new_company if new_company else f"la société avec IU {new_iu}"
            ack_prompt = f"""
            User corrected company to: {company_display}
            Detect language from: "{user_query}"
            
            Write brief acknowledgment (1 sentence) in that language:
            - Acknowledge the correction
            - Say you're proceeding with that company
            
            Examples:
            - French: "Compris, je lance le contrôle fiscal pour {company_display}."
            - English: "Understood, proceeding with fiscal control for {company_display}."
            - Arabic: "مفهوم، سأواصل المراقبة المالية لـ {company_display}"
            """
            
            ack_message = self.llm.call_llm(ack_prompt)
            self.chat_history.add_message(HumanMessage(content=user_query))
            self.chat_history.add_message(AIMessage(content=ack_message))
            
            return self._execute_tax_control_with_iu(
                user_query=user_query,
                company_iu=new_iu,
                skip_history=True
            )
        
        # CAS 3: Rejet mais info partielle ou manquante
        elif confirmation.get("needs_clarification"):
            partial_info = {
                "company_name": confirmation.get("company_name"),
                "company_iu": confirmation.get("company_iu"),
                "user_response": user_query,
                "original_suggestion": last_suggestion
            }
            
            clarification_prompt = Prompt.request_company_clarification(
                user_query=user_query,
                partial_info=partial_info,
                previous_context=self.chat_history
            )
            
            clarification_message = self.llm.call_llm(clarification_prompt)
            
            result = {
                "task": "company_clarification_needed",
                "result": clarification_message,
                "raw": {
                    "status": "awaiting_complete_info",
                    "partial_info": partial_info,
                    "confidence": confirmation.get("confidence", "low")
                }
            }
            
            self.chat_history.add_message(HumanMessage(content=user_query))
            self.chat_history.add_message(AIMessage(content=str(result)))
            
            return result
        
        # CAS 4: Réponse vraiment peu claire
        else:
            # Demander à l'utilisateur de reformuler
            unclear_prompt = f"""
            User's response was unclear: "{user_query}"
            Previous suggestion was for company: {last_suggestion['suggested_company']}
            
            Detect language and write a polite message (2-3 sentences) asking them to:
            - Either confirm the suggestion
            - Or provide correct company name and IU
            
            Be friendly and patient. Give clear example format.
            """
            
            unclear_message = self.llm.call_llm(unclear_prompt)
            
            result = {
                "task": "company_confirmation_unclear",
                "result": unclear_message,
                "raw": {
                    "status": "unclear_response",
                    "original_suggestion": last_suggestion
                }
            }
            
            self.chat_history.add_message(HumanMessage(content=user_query))
            self.chat_history.add_message(AIMessage(content=str(result)))
            
            return result
    def _generate_no_match_message(self, user_query: str, file_name: str) -> str:
            """
            Génère un message demandant à l'utilisateur de fournir l'IU manuellement.
            """
            prompt = f"""
            You are GovFlow assistant. The user uploaded a file '{file_name}' for fiscal control,
            but no matching company was found in the database.
            
            Detect the language of this query: "{user_query}"
            
            Write a polite message in that language explaining:
            1. The company could not be identified automatically
            2. Ask them to provide the company name and IU number
            3. Example format: "Company Name, IU: 12345678"
            
            Keep it short and professional.
            """
            
            return self.llm.call_llm(prompt)

    # def _execute_tax_control_with_iu(self, user_query: str, company_iu: str):
    #         """
    #         Exécute le contrôle fiscal avec un IU confirmé.
    #         """
    #         payload = self._extract_payload(user_query)
    #         achats_local_dir = payload.get(
    #             "achats_dir", "ai/src/agents/govflow/data/achats"
    #         )
            
    #         prep = self._prepare_achats_for_tax_control(achats_local_dir)
            
    #         if prep["status"] == "error":
    #             tax_raw = {
    #                 "status": "error",
    #                 "reason": prep.get("reason", "UNKNOWN")
    #             }
    #             explain_prompt = Prompt.tax_control_missing_achats(
    #                 user_query=user_query,
    #                 previous_context=self.chat_history
    #             )
    #             ai_response = self.llm.call_llm(explain_prompt)
    #         else:
    #             payload["achats_dir"] = prep["local_dir"]
    #             payload["seller_iu"] = company_iu
    #             tax_raw = self.task_tax_control(payload)
                
    #             if tax_raw.get("status") == "success":
    #                 interp_prompt = Prompt.interpret_tax_control(
    #                     user_query=user_query,
    #                     tax_raw=tax_raw,
    #                     previous_context=self.chat_history
    #                 )
    #                 ai_response = self.llm.call_llm(interp_prompt)
    #             else:
    #                 generic_msg_prompt = Prompt.tax_control_missing_achats(
    #                     user_query=user_query,
    #                     previous_context=self.chat_history
    #                 )
    #                 ai_response = self.llm.call_llm(generic_msg_prompt)
            
    #         result = {
    #             "task": "tax_control_task",
    #             "result": ai_response,
    #             "raw": tax_raw
    #         }
            
    #         # Sauvegarder dans l'historique
    #         self.chat_history.add_message(HumanMessage(content=user_query))
    #         self.chat_history.add_message(AIMessage(content=str(result)))
            
    #         return result
    
    
    def _execute_tax_control_with_iu(self, user_query: str, company_iu: str, skip_history: bool = False):
            """
            Exécute le contrôle fiscal avec un IU confirmé.
            """
            payload = self._extract_payload(user_query)
            achats_local_dir = payload.get(
                "achats_dir", "ai/src/agents/govflow/data/achats"
            )
            
            prep = self._prepare_achats_for_tax_control(achats_local_dir)
            
            if prep["status"] == "error":
                # Generate multilingual message asking user to upload ACHATS files
                explain_prompt = Prompt.tax_control_missing_achats(
                    user_query=user_query,
                    previous_context=self.chat_history
                )
                ai_response = self.llm.call_llm(explain_prompt)
                
                # Return specific task type instead of tax_control_task to avoid Pydantic errors
                result = {
                    "task": "achats_upload_required",
                    "result": ai_response,
                    "raw": {
                        "status": "awaiting_achats",
                        "reason": prep.get("reason", "NO_ACHATS_IN_MINIO"),
                        "message": "Please upload ACHATS files of other companies to proceed with tax control"
                    }
                }
                
                if not skip_history:
                    self.chat_history.add_message(HumanMessage(content=user_query))
                    self.chat_history.add_message(AIMessage(content=str(result)))
                
                return result  # Early return - don't continue with incomplete data
            
            # Continue with normal tax control flow if ACHATS files exist
            else:
                payload["achats_dir"] = prep["local_dir"]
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
            
            # Sauvegarder dans l'historique seulement si pas déjà fait
            if not skip_history:
                self.chat_history.add_message(HumanMessage(content=user_query))
                self.chat_history.add_message(AIMessage(content=str(result)))
            
            # NOTE: Cleanup désactivé pour éviter les erreurs de fichier introuvable
            # Le nettoyage automatique causait des erreurs car le fichier était supprimé
            # avant la fin du traitement complet
            # if tax_raw.get("status") == "success":
            #     self._cleanup_local_uploaded_file()
            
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

                # --- CRITIQUE: Tentative de récupération depuis MinIO si fichier local manquant ---
                if (not ventes_path or not os.path.exists(ventes_path)) and getattr(self, "document_id",None):
                    print(f"[DEBUG] Ventes file missing locally. Attempting restore for doc_id: {self.document_id}")
                    
                    # TENTATIVE 1: Récupération depuis MinIO via URL stockée
                    minio_url = get_ventes_minio_url_for_document(self.document_id)
                    
                    if minio_url:
                        print(f"[DEBUG] Found MinIO URL: {minio_url}")
                        try:
                            # minio_url peut être une URL pré-signée ou une URL normale
                            # Extraire l'object_name
                            bucket_part = f"/{self.file_service.bucket}/"
                            
                            if bucket_part in minio_url:
                                object_name = minio_url.split(bucket_part, 1)[1]
                                # Supprimer les paramètres de requête si présents (URLs pré-signées)
                                if "?" in object_name:
                                    object_name = object_name.split("?")[0]
                                    
                                # Décoder l'URL (espaces transformés en %20, etc)
                                import urllib.parse
                                object_name = urllib.parse.unquote(object_name)
                                
                                print(f"[DEBUG] Downloading from MinIO: {object_name}")
                                
                                # Télécharger
                                download_dir = "uploads/govflow"
                                original_filename = os.path.basename(object_name)
                                local_path = os.path.join(download_dir, original_filename)
                                Path(download_dir).mkdir(parents=True, exist_ok=True)
                                
                                print(f"[DEBUG] Downloading to: {local_path}")
                                download_file(object_name, local_path, self.file_service.bucket)
                                
                                if os.path.exists(local_path):
                                    ventes_path = local_path
                                    self.source_file_path = local_path
                                    print(f"[DEBUG] File restored successfully from MinIO to: {local_path}")
                                else:
                                    print(f"[DEBUG] Download succeeded but file not found at {local_path}")
                            else:
                                print(f"[DEBUG] Bucket {self.file_service.bucket} not found in URL {minio_url}")
                        except Exception as e:
                            print(f"[DEBUG] Failed to restore file from MinIO: {e}")
                            print("[DEBUG] Will try database fallback...")
                    
                    # TENTATIVE 2: Reconstruction depuis la base de données (FALLBACK)
                    if not ventes_path or not os.path.exists(ventes_path):
                        print("[DEBUG] MinIO restore failed or no URL found. Trying database fallback...")
                        from ai.src.agents.govflow.db.restore_from_db import recreate_ventes_file_from_db
                        
                        download_dir = "uploads/govflow"
                        Path(download_dir).mkdir(parents=True, exist_ok=True)
                        restored_file_path = os.path.join(download_dir, f"VENTES_restored_{self.document_id}.xlsx")
                        
                        success = recreate_ventes_file_from_db(self.document_id, restored_file_path)
                        
                        if success and os.path.exists(restored_file_path):
                            ventes_path = restored_file_path
                            self.source_file_path = restored_file_path
                            print(f"[DEBUG] File successfully recreated from database to: {restored_file_path}")
                        else:
                            print("[DEBUG] Database fallback failed - no data found in fiscal_ventes table")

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

                #  AJOUT DES COLONNES IU ET COMPANY_NAME DANS LES FICHIERS EXCEL
                # Récupérer company_name depuis l'IU
                company_name_from_iu = get_company_name_by_iu(seller_iu) if seller_iu else company_name
                
                # IS Mensuel : Insérer iu et company_name après year_month
                if 'year_month' in df_is_mensuel.columns:
                    year_month_idx = df_is_mensuel.columns.get_loc('year_month') + 1
                    df_is_mensuel.insert(year_month_idx, 'iu', seller_iu)
                    df_is_mensuel.insert(year_month_idx + 1, 'company_name', company_name_from_iu)
                else:
                    # Fallback: ajouter au début
                    df_is_mensuel.insert(0, 'iu', seller_iu)
                    df_is_mensuel.insert(1, 'company_name', company_name_from_iu)
                
                # IS Annuel : Insérer iu et company_name après Année
                if 'Année' in df_is_yearly.columns:
                    annee_idx = df_is_yearly.columns.get_loc('Année') + 1
                    df_is_yearly.insert(annee_idx, 'iu', seller_iu)
                    df_is_yearly.insert(annee_idx + 1, 'company_name', company_name_from_iu)
                else:
                    # Fallback: ajouter au début
                    df_is_yearly.insert(0, 'iu', seller_iu)
                    df_is_yearly.insert(1, 'company_name', company_name_from_iu)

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
                        save_minio_file_link(self.document_id, "cross", up_global["file_url"], iu=seller_iu)

                    # is mensuel
                    if os.path.exists(is_mensuel_file):
                        df_mensuel = pd.read_excel(is_mensuel_file)
                        # Récupérer company_name depuis l'IU
                        company_name_from_iu = get_company_name_by_iu(seller_iu) if seller_iu else company_name
                        save_is_mensuel(self.document_id, df_mensuel, iu=seller_iu, company_name=company_name_from_iu)
                        up_mensuel = self.file_service.upload_to_storage(
                            is_mensuel_file, department=is_mensuel_folder
                        )
                        return_dict["is_mensuel"] = up_mensuel["file_url"]
                        save_minio_file_link(self.document_id, "is_calcule_mensuel", up_mensuel["file_url"], iu=seller_iu)

                    # is annuel
                    if os.path.exists(is_annuel_file):
                        df_annuel = pd.read_excel(is_annuel_file)
                        # Récupérer company_name depuis l'IU
                        company_name_from_iu = get_company_name_by_iu(seller_iu) if seller_iu else company_name
                        save_is_annuel(self.document_id, df_annuel, iu=seller_iu, company_name=company_name_from_iu)
                        up_annuel = self.file_service.upload_to_storage(
                            is_annuel_file, department=is_annuel_folder
                        )
                        return_dict["is_annuel"] = up_annuel["file_url"]
                        save_minio_file_link(self.document_id, "is_annuel", up_annuel["file_url"], iu=seller_iu)
                
                for temp_file in [global_file, is_mensuel_file, is_annuel_file]:
                    try:
                        if os.path.exists(temp_file):
                            os.remove(temp_file)
                            print(f"[INFO] Fichier local supprimé : {temp_file}")
                    except (FileNotFoundError, OSError) as e:
                        # Le fichier a déjà été supprimé par le cleanup automatique
                        print(f"[INFO] Fichier déjà supprimé : {temp_file}")

                return return_dict
    
    # def task_tax_control(self, payload: Dict[str, Any]):
    #             """
    #             Exécute le contrôle fiscal en comparant :
    #             - le fichier VENTES = fichier actuellement uploadé (self.source_file_path)
    #             - les fichiers ACHATS = tous les fichiers présents dans un dossier local
    #             miroir du dossier MinIO `Fiscal & Accounting/achats`.
    #             """
    #             from datetime import datetime

    #             # 1) Chemin du fichier VENTES
    #             ventes_path = payload.get("ventes_path") or getattr(self, "source_file_path", None)

    #             # 2) Dossier ACHATS local (à synchroniser avec MinIO: Fiscal & Accounting/achats)
    #             achats_dir = payload.get("achats_dir") or "ai/src/agents/govflow/data/achats"

    #             if not ventes_path:
    #                 return {
    #                     "status": "error",
    #                     "message": "Aucun fichier VENTES disponible (source_file_path manquant)."
    #                 }

    #             if not os.path.exists(ventes_path):
    #                 return {
    #                     "status": "error",
    #                     "message": f"Le fichier VENTES n'existe pas : {ventes_path}"
    #                 }

    #             if not os.path.isdir(achats_dir):
    #                 return {
    #                     "status": "error",
    #                     "message": f"Le dossier ACHATS n'existe pas : {achats_dir}"
    #                 }

    #             # 3) Construire le tableau croisé global
    #             df_global = self.cross_service.build_cross_table_global(
    #                 ventes_path=ventes_path,
    #                 achats_dir=achats_dir
    #             )

    #             # 4) IS mensuel
    #             df_is_mensuel = self.cross_service.build_is_calcule_with_achats_file(
    #                 df_global=df_global,
    #                 ventes_object_name=ventes_path,
    #                 # achats_dir=achats_dir
    #             )

    #             # 4.bis) récupérer le taux IS depuis la classification initiale
    #             taux_is = self._get_taux_is_from_classification(default=0.15)

    #             # 5) IS annuel
    #             df_is_yearly = self.cross_service.build_is_table_yearly(
    #                 df_monthly=df_is_mensuel,
    #                 taux_is=taux_is,
    #                 mois_retard=0
    #             )

    #             # 6) Générer des noms de fichiers UNIQUES (évite les locks sur un nom fixe)
    #             ventes_name = Path(ventes_path).stem          # ex: "Délice_Danone_VENTES (9)"
    #             slug = ventes_name.replace(" ", "_").replace("/", "_")
    #             ts = datetime.now().strftime("%Y%m%d_%H%M%S")

    #             is_mensuel_file = f"IS_Calcule_Mensuel_Final_{slug}_{ts}.xlsx"
    #             is_annuel_file = f"IS_Annuel_{slug}_{ts}.xlsx"

    #             # On entoure pour éviter les PermissionError si jamais Excel garde un fichier ouvert
    #             try:
    #                 df_is_mensuel.to_excel(is_mensuel_file, index=False)
    #             except PermissionError as e:
    #                 print(f"[WARN] PermissionError on {is_mensuel_file}: {e}")
    #                 is_mensuel_file = f"IS_Calcule_Mensuel_Final_{slug}_{ts}_alt.xlsx"
    #                 df_is_mensuel.to_excel(is_mensuel_file, index=False)

    #             try:
    #                 df_is_yearly.to_excel(is_annuel_file, index=False)
    #             except PermissionError as e:
    #                 print(f"[WARN] PermissionError on {is_annuel_file}: {e}")
    #                 is_annuel_file = f"IS_Annuel_{slug}_{ts}_alt.xlsx"
    #                 df_is_yearly.to_excel(is_annuel_file, index=False)

    #             # 7) Global cross (déjà exporté dans build_cross_table_global)
    #             ventes_name = Path(ventes_path).stem
    #             company_name = ventes_name.replace("_VENTES", "").replace("_ventes", "")
    #             global_file = f"cross_GLOBAL_MENSUEL_{ventes_name}.xlsx"

    #             # 8) Détection des anomalies
    #             anomalies_df = df_global[df_global["statut"].isin(["NON MATCH", "VENTE NON DÉCLARÉE"])].copy()

    #             anomalies = []
    #             if not anomalies_df.empty:
    #                 for _, r in anomalies_df.iterrows():
    #                     ht_v = float(r.get("ht_vente_mois", 0.0) or 0.0)
    #                     ht_a = float(r.get("ht_achat_mois", 0.0) or 0.0)

    #                     anomalies.append({
    #                         "year_month": str(r.get("year_month", "")),
    #                         "client": str(r.get("client", "")),
    #                         "fournisseur": str(r.get("fournisseur", "")),
    #                         "statut": str(r.get("statut", "")),
    #                         "factures_ventes": str(r.get("factures_ventes", "")),
    #                         "factures_achats": str(r.get("factures_achats", "")),
    #                         "ht_vente_mois": ht_v,
    #                         "ht_achat_mois": ht_a,
    #                         "ecart_ht": round(ht_v - ht_a, 2)
    #                     })

    #             suspicion = len(anomalies) > 0

    #             # 9) Résumé annuel pour le rapport
    #             yearly_summary = []
    #             if df_is_yearly is not None and not df_is_yearly.empty:
    #                 for _, y in df_is_yearly.iterrows():
    #                     yearly_summary.append({
    #                         "annee": int(y.get("Année")),
    #                         "ht_vente_declaree": float(y.get("HT Vente Déclarée", 0.0) or 0.0),
    #                         "ht_vente_verifiee": float(y.get("HT Vente Vérifiée", 0.0) or 0.0),
    #                         "ht_achat_declaree": float(y.get("HT Achat Déclarée", 0.0) or 0.0),
    #                         "is_calcule": float(y.get("IS Calculé", 0.0) or 0.0),
    #                         "is_declare": float(y.get("IS Déclaré", 0.0) or 0.0),
    #                         "ecart_is": float(y.get("Écart IS", 0.0) or 0.0),
    #                         "is_du": float(y.get("IS dû", 0.0) or 0.0),
    #                         "penalites": float(y.get("Pénalités", 0.0) or 0.0),
    #                         "majoration": float(y.get("Majoration", 0.0) or 0.0),
    #                         "total_a_payer": float(y.get("Total à payer", 0.0) or 0.0),
    #                     })
                        
               

                
    #             return_dict = {
    #                 "status": "success",
    #                 "company_name": company_name,
    #                 "global_file": global_file,
    #                 "is_mensuel": is_mensuel_file,
    #                 "is_annuel": is_annuel_file,
    #                 "anomalies_count": len(anomalies),
    #                 "suspicion": suspicion
    #             }

    #             if self.document_id:
    #                 dept_name = "Fiscal & Accounting"
    #                 cross_folder = f"{dept_name}/cross"
    #                 is_mensuel_folder = f"{dept_name}/is_calcule_mensuel"
    #                 is_annuel_folder = f"{dept_name}/is_annuel"

    #                 # global cross
    #                 if os.path.exists(global_file):
    #                     df_global = pd.read_excel(global_file)
    #                     save_cross_mensuel(self.document_id, df_global)
    #                     up_global = self.file_service.upload_to_storage(
    #                         global_file, department=cross_folder
    #                     )
    #                     return_dict["global_file"] = up_global["file_url"]
    #                     save_minio_file_link(self.document_id, "cross", up_global["file_url"])

    #                 # is mensuel
    #                 if os.path.exists(is_mensuel_file):
    #                     df_mensuel = pd.read_excel(is_mensuel_file)
    #                     save_is_mensuel(self.document_id, df_mensuel)
    #                     up_mensuel = self.file_service.upload_to_storage(
    #                         is_mensuel_file, department=is_mensuel_folder
    #                     )
    #                     return_dict["is_mensuel"] = up_mensuel["file_url"]
    #                     save_minio_file_link(self.document_id, "is_calcule_mensuel", up_mensuel["file_url"])

    #                 # is annuel
    #                 if os.path.exists(is_annuel_file):
    #                     df_annuel = pd.read_excel(is_annuel_file)
    #                     save_is_annuel(self.document_id, df_annuel)
    #                     up_annuel = self.file_service.upload_to_storage(
    #                         is_annuel_file, department=is_annuel_folder
    #                     )
    #                     return_dict["is_annuel"] = up_annuel["file_url"]
    #                     save_minio_file_link(self.document_id, "is_annuel", up_annuel["file_url"])
                
    #             for temp_file in [global_file, is_mensuel_file, is_annuel_file]:
    #                 if os.path.exists(temp_file):
    #                     os.remove(temp_file)
    #                     print(f"[INFO] Fichier local supprimé : {temp_file}")

    #             return return_dict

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
    
    
    
    # Ajoutez ces méthodes dans la classe ConversationalGovFlowAgent

    def _extract_iu_from_query(self, user_query: str) -> dict:
        """
        Extrait l'IU et le nom de société depuis la requête utilisateur.
        """
        prompt = Prompt.extract_company_iu_from_query(user_query)
        result = self.llm.call_llm_json(prompt)
        return result or {"company_iu": None, "company_name": None}

    def _suggest_company_and_wait_confirmation(
        self, 
        user_query: str, 
        file_name: str, 
        partial_company_name: str
    ) -> dict:
        """
        Suggère une société correspondante et attend la confirmation utilisateur.
        Retourne un dict avec le statut et l'IU confirmé ou None.
        """
        # Chercher les correspondances les plus proches
        matches = find_closest_company_matches(partial_company_name, limit=3)
        
        if not matches or matches[0]["similarity"] < 0.3:
            # Aucune correspondance raisonnable trouvée
            return {
                "status": "no_match_found",
                "message": None,
                "suggested_iu": None,
                "awaiting_confirmation": False
            }
        
        # Préparer les suggestions pour le LLM
        matches_text = "\n".join([
            f"- {m['company_name']} (IU: {m['iu']}, similarité: {m['similarity']:.0%})"
            for m in matches
        ])
        
        # Générer le message de suggestion
        suggestion_prompt = Prompt.suggest_company_match(
            user_query=user_query,
            file_name=file_name,
            closest_matches=matches_text,
            previous_context=self.chat_history
        )
        
        suggestion_message = self.llm.call_llm(suggestion_prompt)
        
        return {
            "status": "awaiting_confirmation",
            "message": suggestion_message,
            "suggested_company": matches[0]["company_name"],
            "suggested_iu": matches[0]["iu"],
            "all_matches": matches
        }

    def _parse_confirmation_response(self, user_response: str) -> dict:
        """
        Parse la réponse de confirmation de l'utilisateur.
        """
        prompt = Prompt.parse_company_confirmation(
            user_response=user_response,
            previous_context=self.chat_history
        )
        
        result = self.llm.call_llm_json(prompt)
        return result or {
            "is_confirmation": False,
            "company_name": None,
            "company_iu": None,
            "needs_clarification": True
        }
    
    def _handle_company_confirmation_flow(self, user_query: str, last_suggestion: dict) -> dict:
        """
        Gère le flow de confirmation de société après avoir suggéré des correspondances.
        
        Args:
            user_query: La réponse de l'utilisateur (confirmation ou correction)
            last_suggestion: Le dict 'raw' de la suggestion précédente
        
        Returns:
            dict: Résultat du contrôle fiscal ou nouveau message de clarification
        """
        print(f"[DEBUG] Handling company confirmation flow. User query: {user_query}")
        print(f"[DEBUG] Last suggestion: {last_suggestion}")
        
        # Parser la réponse de confirmation
        confirmation = self._parse_confirmation_response(user_query)
        print(f"[DEBUG] Parsed confirmation: {confirmation}")
        
        # Cas 1 : Utilisateur confirme la suggestion
        if confirmation.get("is_confirmation"):
            suggested_iu = last_suggestion.get("suggested_iu")
            
            if not suggested_iu:
                # Aucune suggestion IU disponible, demander manuellement
                error_msg = self._generate_no_match_message(user_query, "")
                return {
                    "task": "other",
                    "result": error_msg,
                    "raw": {"status": "error", "reason": "NO_IU_TO_CONFIRM"}
                }
            
            print(f"[DEBUG] User confirmed. Executing tax control with IU: {suggested_iu}")
            # Exécuter le contrôle fiscal avec l'IU confirmé
            return self._execute_tax_control_with_iu(
                user_query=user_query,
                company_iu=suggested_iu
            )
        
        # Cas 2 : Utilisateur fournit un nouvel IU
        elif not confirmation.get("needs_clarification"):
            new_iu = confirmation.get("company_iu")
            new_company = confirmation.get("company_name")
            
            if new_iu:
                # Sauvegarder temporairement le nouveau mapping
                if new_company:
                    save_temporary_company_iu(new_company, new_iu)
                
                print(f"[DEBUG] User provided new IU: {new_iu}. Executing tax control.")
                # Exécuter avec le nouvel IU
                return self._execute_tax_control_with_iu(
                    user_query=user_query,
                    company_iu=new_iu
                )
            else:
                # IU manquant dans la réponse
                clarification_prompt = f"""
                You are GovFlow assistant. The user's response was unclear.
                
                User said: "{user_query}"
                
                Detect the language and ask them to either:
                1. Confirm the suggested company, OR
                2. Provide the correct company name and IU in format: "Company Name, IU: 12345678"
                
                Keep it short and professional.
                """
                clarification_msg = self.llm.call_llm(clarification_prompt)
                
                return {
                    "task": "company_confirmation_unclear",
                    "result": clarification_msg,
                    "raw": {"status": "awaiting_clarification"}
                }
        
        # Cas 3 : Réponse peu claire
        else:
            clarification_prompt = f"""
            You are GovFlow assistant. The user's response was ambiguous.
            
            User said: "{user_query}"
            
            Detect the language and politely ask them to clarify if they:
            1. Confirm the suggested company (yes/oui), OR
            2. Want to provide different company details
            
            Be concise and friendly.
            """
            clarification_msg = self.llm.call_llm(clarification_prompt)
            
            return {
                "task": "company_clarification_needed",
                "result": clarification_msg,
                "raw": {"status": "needs_clarification"}
            }

    def _cleanup_local_uploaded_file(self):
        """
        Supprime tout le dossier uploads/govflow après traitement réussi du contrôle fiscal.
        Tous les fichiers sont déjà sauvegardés dans MinIO et la base de données, donc la suppression
        locale n'affecte pas la persistance des données.
        
        Sécurité:
        - Supprime uniquement le dossier uploads/govflow
        - Gère les erreurs (dossier déjà supprimé, permissions, etc.)
        - Logs toutes les actions pour traçabilité
        """
        import shutil
        
        # Définir le chemin du dossier à nettoyer
        cleanup_dir = "uploads/govflow"
        
        # Vérification de sécurité: le dossier doit exister
        if not os.path.exists(cleanup_dir):
            print(f"[CLEANUP] Directory already cleaned or doesn't exist: {cleanup_dir}")
            return
        
        try:
            # Compter les fichiers avant suppression pour le log
            file_count = sum(len(files) for _, _, files in os.walk(cleanup_dir))
            
            # Supprimer tout le dossier et son contenu
            shutil.rmtree(cleanup_dir)
            print(f"[CLEANUP] ✓ Successfully deleted entire directory: {cleanup_dir}")
            print(f"[CLEANUP] Removed {file_count} file(s) from local storage")
            print(f"[CLEANUP] All files are preserved in MinIO and database")
        except PermissionError as e:
            print(f"[CLEANUP] ✗ Permission denied when deleting {cleanup_dir}: {e}")
            print(f"[CLEANUP] Some files may be locked by another process")
        except Exception as e:
            print(f"[CLEANUP] ✗ Error deleting directory {cleanup_dir}: {e}")

