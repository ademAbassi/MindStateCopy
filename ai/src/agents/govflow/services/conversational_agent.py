

import json
from langchain_core.messages import HumanMessage, AIMessage
from langchain_community.chat_message_histories import SQLChatMessageHistory
from typing import Optional, Dict, Any
from ai.src.agents.govflow.prompts import Prompt
from ai.src.agents.govflow.services.cross_table_service import CrossTableService
from ai.src.agents.govflow.services.llm_service import llm_service
class ConversationalGovFlowAgent:

    def __init__(self, raw_text, engine, session_id="default_session"):
        self.raw_text = raw_text  
        self.llm = llm_service
        self.session_id = session_id
        self.cross_service = CrossTableService()
        # mémoire SQL
        self.chat_history = SQLChatMessageHistory(
            session_id=session_id,
            connection=engine,
            table_name="govflow_history"
        )



    
    # ----------------- Pipeline interactif -----------------
    def run_pipeline_interactive(self):
            result = {}
            # ---------------------------------------------
            # 1. CLASSIFICATION
            cls_prompt = Prompt.classify_document(self.raw_text)
            classification = self.llm.call_llm_json(cls_prompt)
            print("classification", classification)
            result["classification"] = classification  # save and refine
            # ---------------------------------------------
            # 2. KEY INFORMATION
            info_prompt = Prompt.extract_key_information(self.raw_text)
            key_info = self.llm.call_llm_json(info_prompt)
            result["key_information"] = key_info
            # ---------------------------------------------
            # 3. SUMMARY
            sum_prompt = Prompt.summarize_document(self.raw_text)
            summary = self.llm.call_llm_json(sum_prompt)
            result["summary"] = summary
            # ---------------------------------------------
            # FINAL OUTPUT
            # ---------------------------------------------
            return {
                "type_document": classification.get("document_type"),
                "auteur": key_info.get("author") or classification.get("author"),
                "service_concerne": classification.get("relevant_department"),
                "date": key_info.get("date"),
                "informations_cles": key_info,
                "resume": summary.get("global_summary"),
            }

    

    # ----------------- Mode conversationnel -----------------
    def run(self, user_query: str):
        messages = self.chat_history.messages.copy()
        messages.append(HumanMessage(content=user_query))

        # Identify the task
        task_prompt = Prompt.classify_query(user_query, self.chat_history)
        task_resp = self.llm.call_llm_json(task_prompt)
        print("task_resp", task_resp)

        # Sécurité si task_resp n'est pas un dict
        if not isinstance(task_resp, dict):
            task_resp = {"task": "other"}

        task = task_resp.get("task", "other")

        # ---------------- TASK HANDLING ----------------
        if task == "classification":
            # Step 1 → JSON classification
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

        
        # elif task == "key_information":
        #     info_prompt = Prompt.extract_key_information(self.raw_text)
        #     json_result = self.llm.call_llm_json(info_prompt)
        #     interp_prompt = Prompt.interpret_key_information(user_query, json_result, self.chat_history)
        #     ai_response = self.llm.call_llm(interp_prompt)
        #     result = {"task":"key_information","result": ai_response,"raw": json_result}
        # elif task == "tax_control_task":
            #     payload = self._extract_payload(user_query)
            #     result = self.task_tax_control(payload)


        else:
            prompt = Prompt.other_tasks(user_query, self.raw_text, self.chat_history)
            ai_response = self.llm.call(prompt)

            result = {
                "task": "other",
                "result": ai_response
            }

        # ---------------- SAVE HISTORY ----------------
        self.chat_history.clear()
        for m in messages:
            self.chat_history.add_message(m)
        self.chat_history.add_message(AIMessage(content=str(result)))


        return result


    
    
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

    def handle_classification(self):
        """Handle the classification task interactively."""
        while True:
            cls_prompt = Prompt.classify_document(self.raw_text)
            classification = self.llm.call_llm_json(cls_prompt)
            print("\n Proposed classification:")
            print(json.dumps(classification, indent=2, ensure_ascii=False))

            if input("\n Accept classification? (yes/no): ").strip().lower() == "yes":
                break
            else:
                print("🔁 Regenerating classification...\n")
                # If not accepted, refine the classification
                cls_prompt_refine = Prompt.classify_document_refine(self.raw_text, json.dumps(classification))
                classification = self.llm.call_llm_json(cls_prompt_refine)

        return classification

    def handle_key_information(self):
        """Handle the key information extraction task interactively."""
        while True:
            info_prompt = Prompt.extract_key_information(self.raw_text)
            key_info = self.llm.call_llm_json(info_prompt)
            print("\n Proposed key information:")
            print(json.dumps(key_info, indent=2, ensure_ascii=False))

            if input("\n👍 Accept key information? (yes/no): ").strip().lower() == "yes":
                break
            else:
                print("🔁 Regenerating key information...\n")
                # If not accepted, refine the key information
                info_prompt_refine = Prompt.extract_key_information_refine(self.raw_text, json.dumps(key_info))
                key_info = self.llm.call_llm_json(info_prompt_refine)

        return key_info

    def handle_summary(self):
        """Handle the summarization task interactively."""
        while True:
            sum_prompt = Prompt.summarize_document(self.raw_text)
            summary = self.llm.call_llm_json(sum_prompt)
            print("\n📌 Proposed summary:")
            print(summary.get("global_summary"))

            if input("\n👍 Accept summary? (yes/no): ").strip().lower() == "yes":
                break
            else:
                print("🔁 Regenerating summary...\n")
                # If not accepted, refine the summary
                sum_prompt_refine = Prompt.summarize_document_refine(self.raw_text, json.dumps(summary))
                summary = self.llm.call_llm_json(sum_prompt_refine)

        return summary
    
    def task_tax_control(self, payload: Dict[str, Any]):

        ventes_path = payload.get("ventes_path")
        achats_dir = payload.get("achats_dir")

        if not ventes_path or not achats_dir:
            return {
                "status": "error",
                "message": "Payload invalid : 'ventes_path' et 'achats_dir' nécessaires"
            }

        # Étape 1 – CrossTable global
        df_global = self.tax_service.build_cross_table_global(
            ventes_path, achats_dir
        )

        # Étape 2 – IS mensuel
        df_is_mensuel = self.tax_service.build_is_calcule_with_achats_file(
            df_global=df_global,
            ventes_path=ventes_path,
            achats_dir=achats_dir
        )
        df_is_mensuel.to_excel("IS_Calcule_Mensuel_Final.xlsx", index=False)

        # Étape 3 – IS annuel
        df_is_yearly = self.tax_service.build_is_table_yearly(
            df_monthly=df_is_mensuel,
            taux_is=0.15,
            mois_retard=0
        )
        df_is_yearly.to_excel("IS_Annuel.xlsx", index=False)

        return {
            "status": "success",
            "global_file": "cross_GLOBAL_MENSUEL.xlsx",
            "is_mensuel": "IS_Calcule_Mensuel_Final.xlsx",
            "is_annuel": "IS_Annuel.xlsx",
        }


    def handle_other_tasks(self, user_query):
        """Handle any other tasks (beyond classification, key information, and summary)."""
        prompt = Prompt.other_tasks(user_query, self.raw_text, self.chat_history)
        result = self.llm.call(prompt)
        return result
    