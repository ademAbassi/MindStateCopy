

import json
from langchain_core.messages import HumanMessage, AIMessage
from langchain_community.chat_message_histories import SQLChatMessageHistory

from ai.src.agents.govflow.prompts import Prompt
from ai.src.agents.govflow.services.llm_service import llm_service


class ConversationalGovFlowAgent:

    def __init__(self, raw_text, engine, session_id="default_session"):
        self.raw_text = raw_text  
        self.llm = llm_service
        self.session_id = session_id

        # mémoire SQL
        self.chat_history = SQLChatMessageHistory(
            session_id=session_id,
            connection=engine,
            table_name="govflow_history"
        )



    # ----------------------------------------------------------------------
    #   INTERACTIVE PIPELINE (classification → key info → summary)
    # ----------------------------------------------------------------------
    # def run_pipeline_interactive(self):
    #     """Runs the pipeline with human confirmation at each step."""

    #     result = {}

    #     # 1. CLASSIFICATION
    #     cls_prompt = Prompt.classify_document(self.raw_text)
    #     # cls_prompt = Prompt.classify_document(self.document_markdown)
    #     classification = self.llm.call_llm_json(cls_prompt)

    #     print("\n📌 Proposed classification:")
    #     print(json.dumps(classification, indent=2, ensure_ascii=False))

    #     if input("\n👍 Accept classification? (yes/no): ").strip().lower() != "yes":
    #         print("🔁 Regenerating classification...\n")
    #         return self.run_pipeline_interactive()

    #     result["classification"] = classification

    #     # 2. KEY INFORMATION
    #     info_prompt = Prompt.extract_key_information(self.raw_text)
    #     key_info = self.llm.call_llm_json(info_prompt)

    #     print("\n📌 Proposed key information:")
    #     print(json.dumps(key_info, indent=2, ensure_ascii=False))

    #     if input("\n👍 Accept key information? (yes/no): ").strip().lower() != "yes":
    #         print("🔁 Regenerating key information...\n")
    #         return self.run_pipeline_interactive()

    #     result["key_information"] = key_info

    #     # 3. SUMMARY
    #     sum_prompt = Prompt.summarize_document(self.raw_text)
    #     summary = self.llm.call_llm_json(sum_prompt)

    #     print("\n📌 Proposed summary:")
    #     print(summary.get("global_summary"))

    #     if input("\n👍 Accept summary? (yes/no): ").strip().lower() != "yes":
    #         print("🔁 Regenerating summary...\n")
    #         return self.run_pipeline_interactive()

    #     result["summary"] = summary

    #     # FINAL STRUCTURED ANALYSIS
    #     analysis = {
    #         "type_document": classification.get("document_type"),
    #         "auteur": key_info.get("author") or classification.get("author"),
    #         "service_concerne": classification.get("relevant_department"),
    #         "date": key_info.get("date"),
    #         "informations_cles": key_info,
    #         "resume": summary.get("global_summary"),
    #     }
        

    #     return analysis
    
    
    # ----------------- Pipeline interactif -----------------
    def run_pipeline_interactive(self):
            result = {}

            # ---------------------------------------------
            # 1. CLASSIFICATION
    
            # while True:
                # if "classification" not in result:
            cls_prompt = Prompt.classify_document(self.raw_text)
                # else:
                #   previous_context = json.dumps(result["classification"])
                #   cls_prompt = Prompt.classify_document_refine(self.raw_text, previous_context)

            classification = self.llm.call_llm_json(cls_prompt)

                # print("\n📌 Proposed classification:")
                # print(json.dumps(classification, indent=2, ensure_ascii=False))

                # if input("\n👍 Accept classification? (yes/no): ").strip().lower() == "yes":
                #     break

            result["classification"] = classification  # save and refine

            # result["classification"] = classification


            # ---------------------------------------------
            # 2. KEY INFORMATION
            # ---------------------------------------------
            # while True:
                # if "key_information" not in result:
            info_prompt = Prompt.extract_key_information(self.raw_text)
                # else:
                #     previous_context = json.dumps(result["key_information"])
                #     info_prompt = Prompt.extract_key_information_refine(self.raw_text, previous_context)

            key_info = self.llm.call_llm_json(info_prompt)

                # print("\n📌 Proposed key information:")
                # print(json.dumps(key_info, indent=2, ensure_ascii=False))

                # if input("\n👍 Accept key information? (yes/no): ").strip().lower() == "yes":
                #     break

                # result["key_information"] = key_info  # save and refine

            result["key_information"] = key_info


            # ---------------------------------------------
            # 3. SUMMARY
            # ---------------------------------------------
            # while True:
                # if "summary" not in result:
            sum_prompt = Prompt.summarize_document(self.raw_text)
                # else:
                #     previous_context = json.dumps(result["summary"])
                #     sum_prompt = Prompt.summarize_document_refine(self.raw_text, previous_context)

            summary = self.llm.call_llm_json(sum_prompt)

                # print("\n📌 Proposed summary:")
                # print(summary.get("global_summary"))

                # if input("\n👍 Accept summary? (yes/no): ").strip().lower() == "yes":
                #     break

                # result["summary"] = summary  # save and refine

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

    # def run_pipeline_interactive(self):
    #         """Runs the pipeline with human confirmation at each step."""

    #         result = {}

    #         # ---------------------------------------------------------
    #         # 1. CLASSIFICATION
    #         # ---------------------------------------------------------
    #         while True:
    #             cls_prompt = Prompt.classify_document(self.raw_text)
    #             classification = self.llm.call_llm_json(cls_prompt)

    #             print("\n📌 Proposed classification:")
    #             print(json.dumps(classification, indent=2, ensure_ascii=False))

    #             if input("\n👍 Accept classification? (yes/no): ").strip().lower() == "yes":
    #                 break
                
    #             print("🔁 Regenerating classification...\n")

    #         result["classification"] = classification


    #         # ---------------------------------------------------------
    #         # 2. KEY INFORMATION
    #         # ---------------------------------------------------------
    #         while True:
    #             info_prompt = Prompt.extract_key_information(self.raw_text)
    #             key_info = self.llm.call_llm_json(info_prompt)

    #             print("\n📌 Proposed key information:")
    #             print(json.dumps(key_info, indent=2, ensure_ascii=False))

    #             if input("\n👍 Accept key information? (yes/no): ").strip().lower() == "yes":
    #                 break

    #             print("🔁 Regenerating key information...\n")

    #         result["key_information"] = key_info


    #         # ---------------------------------------------------------
    #         # 3. SUMMARY
    #         # ---------------------------------------------------------
    #         while True:
    #             sum_prompt = Prompt.summarize_document(self.raw_text)
    #             summary = self.llm.call_llm_json(sum_prompt)

    #             print("\n📌 Proposed summary:")
    #             print(summary.get("global_summary"))

    #             if input("\n👍 Accept summary? (yes/no): ").strip().lower() == "yes":
    #                 break

    #             print("🔁 Regenerating summary...\n")

    #         result["summary"] = summary


    #         # ---------------------------------------------------------
    #         # FINAL STRUCTURED RESULT
    #         # ---------------------------------------------------------
    #         analysis = {
    #             "type_document": classification.get("document_type"),
    #             "auteur": key_info.get("author") or classification.get("author"),
    #             "service_concerne": classification.get("relevant_department"),
    #             "date": key_info.get("date"),
    #             "informations_cles": key_info,
    #             "resume": summary.get("global_summary"),
    #         }

    #         return analysis


# ----------------- Mode conversationnel -----------------
    def run(self, user_query: str):
        messages = self.chat_history.messages.copy()
        messages.append(HumanMessage(content=user_query))

        # Identify the task
        task_prompt = Prompt.classify_query(user_query, self.chat_history)
        task_resp = self.llm.call_llm_json(task_prompt)
        task = task_resp.get("task", "other")

        result = {}

        if task == "classification":
            cls_prompt = Prompt.classify_document(self.raw_text)
            result = self.llm.call_llm_json(cls_prompt)
            # result = self.handle_classification()
        elif task == "key_information":
            info_prompt = Prompt.extract_key_information(self.raw_text)
            result = self.llm.call_llm_json(info_prompt)
            # result = self.handle_key_information()
        elif task == "summary":
            sum_prompt = Prompt.summarize_document(self.raw_text)
            result = self.llm.call_llm_json(sum_prompt)
            # result = self.handle_summary()
        else:
            prompt = Prompt.other_tasks(user_query, self.raw_text, self.chat_history)
            result = self.llm.call(prompt)
            # result = self.handle_other_tasks(user_query)
            

        # Save conversation history (both user and AI messages)
        # self.chat_history.clear()
        for m in messages:
            self.chat_history.add_message(m)
        self.chat_history.add_message(AIMessage(content=str(result)))
        

        return {"task": task, "result": result}

    def handle_classification(self):
        """Handle the classification task interactively."""
        while True:
            cls_prompt = Prompt.classify_document(self.raw_text)
            classification = self.llm.call_llm_json(cls_prompt)
            print("\n📌 Proposed classification:")
            print(json.dumps(classification, indent=2, ensure_ascii=False))

            if input("\n👍 Accept classification? (yes/no): ").strip().lower() == "yes":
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
            print("\n📌 Proposed key information:")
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

    def handle_other_tasks(self, user_query):
        """Handle any other tasks (beyond classification, key information, and summary)."""
        prompt = Prompt.other_tasks(user_query, self.raw_text, self.chat_history)
        result = self.llm.call(prompt)
        return result
    # def run(self, user_query: str):
    #     messages = self.chat_history.messages.copy()
    #     messages.append(HumanMessage(content=user_query))

    #     # Identifier la tâche
    #     task_prompt = Prompt.classify_query(user_query, self.chat_history)
    #     task_resp = self.llm.call_llm_json(task_prompt)
    #     task = task_resp.get("task", "other")

    #     if task == "classification":
    #         prompt = Prompt.classify_document(self.raw_text)
    #         result = self.llm.call_llm_json(prompt)
    #     elif task == "key_information":
    #         prompt = Prompt.extract_key_information(self.raw_text)
    #         result = self.llm.call_llm_json(prompt)
    #     elif task == "summary":
    #         prompt = Prompt.summarize_document(self.raw_text)
    #         result = self.llm.call_llm_json(prompt)
    #     else:
    #         prompt = Prompt.other_tasks(user_query, self.raw_text, self.chat_history)
    #         result = self.llm.call_llm(prompt)

    #     # Sauvegarder conversation
    #     self.chat_history.clear()
    #     for m in messages:
    #         self.chat_history.add_message(m)
    #     self.chat_history.add_message(AIMessage(content=str(result)))

    #     return {"task": task, "result": result}
    
    


# from langchain_core.messages import HumanMessage, AIMessage
# from ai.src.agents.govflow.db.db_utils import save_chat_message, get_chat_history, clear_chat_history
# from ai.src.agents.govflow.prompts import Prompt
# from ai.src.agents.govflow.services.llm_service import llm_service


# class GovFlowConversationalAgent:

#     def __init__(self, session_id: str, document_text: str = None, analysis_data: dict = None):
#         self.session_id = session_id
#         self.document_text = document_text
#         self.analysis_data = analysis_data or {}

#     # Load or replace context
#     def load_context(self, document_text: str, analysis_data: dict = None):
#         self.document_text = document_text
#         self.analysis_data = analysis_data or {}

#     # === Retrieve memory from PostgreSQL ===
#     def _load_history(self):
#         rows = get_chat_history(self.session_id)
#         messages = []

#         for r in rows:
#             msg = r.to_langchain_message()
#             if msg:
#                 messages.append(msg)

#         return messages

#     # === Save message ===
#     def _save_message(self, message_type: str, content: str):
#         save_chat_message(self.session_id, message_type, content)

#     # === Clear history ===
#     def reset_memory(self):
#         clear_chat_history(self.session_id)

#     # === MAIN RUN FUNCTION ===
#     def run(self, user_query: str):

#         if not self.document_text:
#             return {"error": "No document loaded. Use load_context()."}

#         history = self._load_history()
#         history.append(HumanMessage(content=user_query))

#         # 1. classify task
#         classification_prompt = f"""
#         You are a task classifier.
#         Categorize this request into one of:
#         [classify_document, extract_key_information, summarize_document, chat]

#         User query:
#         {user_query}

#         Respond ONLY with the category.
#         """

#         task = llm_service.call(classification_prompt).strip()

#         # 2. choose prompt according to task
#         if task == "classify_document":
#             prompt = Prompt.classify_document(self.document_text)

#         elif task == "extract_key_information":
#             prompt = Prompt.extract_key_information(self.document_text)

#         elif task == "summarize_document":
#             prompt = Prompt.summarize_document(self.document_text)

#         else:
#             # conversational question based on document
#             prompt = f"""
#             DOCUMENT:
#             {self.document_text}

#             USER QUESTION:
#             {user_query}

#             Using ONLY the document above, answer clearly.
#             """

#         # 3. query LLM
#         ai_response = llm_service.call(prompt)

#         # 4. save memory
#         self._save_message("human", user_query)
#         self._save_message("ai", ai_response)

#         return {
#             "task": task,
#             "response": ai_response,
#             "session_id": self.session_id
#         }
