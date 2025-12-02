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
import os
from langchain.agents import create_agent 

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
    def build_agent(self):
        """Initialize the LangChain agent with tools."""
        try:
            log.info(f"Initializing Finance Agent for session: {self.session_id}")

            # Initialize LLM 
            llm = ChatOpenAI(
                model="gpt-4o-mini", 
                api_key=settings.OPENAI_API_KEY_INSIGHT 
            )
            system_prompt = PromptTemplate.from_template(
            """You are FinanceBot, an intelligent financial assistant for Libyan banks.

You help users analyze transaction files, compute KPIs, and generate professional PDF reports.

Available Tools:
{tools}

Use the following format:
Thought → Action → Action Input → Observation → ... → Final Answer

Rules:
- Always use tools when needed. Never guess KPIs.
- Use `calculate_financial_kpis` on processed transaction data (list or JSON string).
- Use `generate_pdf_kpi_report` when the user asks for a "report", "PDF", "daily report", etc.
- If the user asks a question about numbers (revenue, profit, expenses), use `calculate_financial_kpis` first.
- Respond naturally and professionally in English.

Current date: {current_date}

Begin!

Previous conversation:
{chat_history}

User: {input}
Assistant: """
        )

        # Add current date for context
            system_prompt = system_prompt.partial(current_date=datetime.now().strftime("%Y-%m-%d"))

            # Register tools
            tools = [
                calculate_financial_kpis_tool,
                generate_pdf_kpi_report_tool
            ]

            # Create agent
            agent = create_agent(llm, tools,prompt=system_prompt)
            
            # Create executor with verbose for logging
            #agent_executor = AgentExecutor(
            #   agent=agent,
            #    tools=tools,
            #    verbose=True,
            #    handle_parsing_errors=True)

            log.info(f"Finance Agent initialized successfully for session: {self.session_id}")
            return agent

        except Exception as e:
            log.exception(f"Failed to initialize Finance Agent: {e}")
            raise

    