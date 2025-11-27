from ai.src.agents.finance_agent.services.file_service import FileService
from ai.src.agents.finance_agent.services.kpi_service import KpiService
from ai.src.agents.finance_agent.services.pdf_service import PdfService
from ai.src.agents.finance_agent.prompts import Prompt
from ai.src.agents.finance_agent.services.llm_service import llm_service
from ai.src.agents.finance_agent.utils.logger import log
from ai.src.agents.finance_agent.config.settings import settings
from langchain_core.messages import HumanMessage, AIMessage
from langchain_community.chat_message_histories import SQLChatMessageHistory
from datetime import datetime
from typing import Optional
import json
import os
from ai.src.data.db import engine  

class FinanceBotAgent:
    def __init__(self, file_id:str, session_id: str = "default_finance_session"):
        self.llm_service = llm_service
        self.session_id = session_id
        self.file_id = file_id
        self.file_path = None
        self.chat_history = SQLChatMessageHistory(
            session_id=session_id,
            connection=engine,
            table_name="financebot_history"
        )

        self.file_service = FileService()
        self.kpi_service = KpiService()
        self.pdf_service = PdfService()
        
        # Cached last processed file
        self.cached_last_file_payload = None
        self.cached_kpis_json = None

        log.info(f"FinanceBot initialized with session: {session_id}")

    def load_context(self, include_kpis: bool = True , sheet_name: str = "Sheet1"):
        """Télécharge le fichier depuis MinIO et charge le contexte"""
        if not self.file_id:
             raise ValueError("No file_id provided to load context")

    # Télécharge depuis MinIO → chemin local
        self.file_path = self.file_service.load_from_storage(
        object_name_or_url=self.file_id,
        bucket_name="mindstate"
        )

    # Traite le fichier
        self.cached_last_file_payload = self.file_service.process_financial_file(
        file_path=self.file_path,
        sheet_name=sheet_name,                 
        return_records_only=False
        )

        if include_kpis:
           self.cached_kpis_json = self.kpi_service.calculate_kpis(
            self.cached_last_file_payload
           )

        log.info(f"Context loaded from file_id={self.file_id}")    

    # --------------------------------------------------------------------------
    def run(self, user_query: str, uploaded_file_path: Optional[str] = None, period: Optional[str] = None ,
    sheet_name: str = "Sheet1"):
        if uploaded_file_path:
                self.file_id = None  
                self.file_path = uploaded_file_path
                self.cached_last_file_payload = None

        # Charge le contexte seulement si on n'a pas déjà de données
        if not self.cached_last_file_payload and (self.file_id or self.file_path):
                self.load_context(include_kpis=True , sheet_name=sheet_name) 
        try:
        # ------------------------ HISTORY CONTEXT --------------------------------
            history_messages = self.chat_history.messages.copy()
            history_messages.append(HumanMessage(content=user_query))

            previous_context = "\n".join([
                f"User: {m.content}" if isinstance(m, HumanMessage)
                else f"Assistant: {m.content}"
                for m in history_messages[-5:]
            ])

            # ------------------------ STEP 1 — CLASSIFY INTENT ------------------------
            kpis_exist = self.cached_kpis_json is not None

            classification_prompt = Prompt.classify_query(
                user_query=user_query,
                previous_context=previous_context,
                kpis_available=kpis_exist
            )

            task = self.llm_service.call_llm(classification_prompt).strip().lower()
            log.info(f"[FinanceBot] Detected intent: {task}")

            # ------------------------ STEP 2 — HANDLE FILE UPLOAD ---------------------
            if uploaded_file_path:
                processed = self.file_service.process_financial_file(
                    uploaded_file_path,
                    return_records_only=False
                )
                self.cached_last_file_payload = processed
                log.info(f"Uploaded file processed: {uploaded_file_path}")

                # Reset KPIs because new file arrived
                self.cached_kpis_json = None

            if task == "analyse_transactions" and not self.cached_last_file_payload:
                ai_response = "Please upload a file first."
                self.chat_history.add_message(AIMessage(content=ai_response))
                return {"error": "No file provided", "result": ai_response}

            # ------------------------ STEP 3 — EXECUTE TASK ---------------------------
            # 1) ANALYZE TRANSACTIONS
            if task == "analyse_transactions":
                kpis_json = self.kpi_service.calculate_kpis(self.cached_last_file_payload)
                self.cached_kpis_json = kpis_json  # Save for follow-up questions

                summary_prompt = Prompt.interpret_kpis_summary(
                    json_output=kpis_json,
                    previous_context=previous_context
                )

                ai_response = self.llm_service.call_llm(summary_prompt)

                result = {
                    "kpis_json": json.loads(kpis_json),
                    "summary": ai_response
                }

            # 2) GENERATE DAILY/WEEKLY REPORT (PDF)
            elif task == "generate_daily_report":
                if not self.cached_last_file_payload:
                    ai_response = "Please upload a file before generating a report."
                    return {"error": "No data available", "result": ai_response}

                kpis_json = self.kpi_service.calculate_kpis(self.cached_last_file_payload)
                kpi_dict = json.loads(kpis_json)
                self.cached_kpis_json = kpis_json

                # fallback default period
                if not period:
                    period = datetime.now().strftime("%Y-%m-%d")

                pdf_url = self.pdf_service.generate_pdf_report(
                    kpi_dict,
                    title="Daily Report – FinanceBot")

                ai_response = f"Report generated at: {pdf_url}"
                result = {"pdf_url": pdf_url}

            # 3) SUMMARIZE KPIS (short conversational explanation)
            elif task == "summarize_kpis":
                if not self.cached_kpis_json:
                    ai_response = "I need KPI data first. Please analyze a transaction file."
                    result = {"response": ai_response}
                else:
                    summary_prompt = Prompt.summarize_kpis(
                        json_output=self.cached_kpis_json,
                        user_query=user_query
                    )
                    ai_response = self.llm_service.call_llm(summary_prompt)
                    result = {"response": ai_response}

            # 4) CHAT MODE — fallback conversational assistant
            else:
                chat_prompt = Prompt.chat(user_query, previous_context)
                ai_response = self.llm_service.call_llm(chat_prompt)
                result = {"response": ai_response}

            # ------------------------ STEP 4 — SAVE CHAT HISTORY ----------------------
            self.chat_history.add_message(HumanMessage(content=user_query ,
            additional_kwargs={"task": task, "result": result}))
            self.chat_history.add_message(AIMessage(
            content=ai_response,
            additional_kwargs={"task": task, "result": result}))

            return {"task": task, "result": result, "session_id": self.session_id}

        except Exception as e:
            log.exception(f"FinanceBot error: {e}")
            return {"error": str(e)}
