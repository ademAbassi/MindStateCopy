from langchain_openai import ChatOpenAI
from ai.src.agents.finance_agent.services.file_service import FileService
from ai.src.agents.finance_agent.services.kpi_service import KpiService
from ai.src.agents.finance_agent.services.pdf_service import PdfService
from ai.src.agents.finance_agent.prompts import Prompt
from ai.src.agents.finance_agent.services.llm_service import llm_service
from ai.src.agents.finance_agent.utils.logger import log
from ai.src.agents.finance_agent.config.settings import settings
from langchain_core.messages import HumanMessage, ToolMessage ,AIMessage
from langchain_community.chat_message_histories import SQLChatMessageHistory
from datetime import datetime
from typing import Optional
import json
import os
from ai.src.data.db import engine  
import os
from langchain.agents import create_agent
from langchain_core.prompts import ChatPromptTemplate
from ai.src.data.db import engine
from ai.src.agents.finance_agent.prompts import Prompt
from ai.src.agents.finance_agent.tools.kpi import  calculate_financial_kpis_tool
from ai.src.agents.finance_agent.tools.pdf import generate_pdf_kpi_report_tool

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
            # Register tools
            tools = [
                calculate_financial_kpis_tool,
                generate_pdf_kpi_report_tool
            ]
            # Create agent
            agent = create_agent(llm, tools,system_prompt=Prompt.system_prompt())
            log.info(f"Finance Agent initialized successfully for session: {self.session_id}")
            return agent

        except Exception as e:
            log.exception(f"Failed to initialize Finance Agent: {e}")
            raise

    def run(self, user_query: str, uploaded_file_path: Optional[str] = None, period: Optional[str] = None,
        sheet_name: str = "Sheet1"):
    
        if uploaded_file_path:
            self.file_id = None
            self.file_path = uploaded_file_path
            self.cached_last_file_payload = None
            self.cached_kpis_json = None  # New file → reset KPIs

    # Load context if not already done
        if not self.cached_last_file_payload and (self.file_id or self.file_path):
            self.load_context(include_kpis=True, sheet_name=sheet_name)

    # Handle new file upload (if any)
        if uploaded_file_path:
            processed = self.file_service.process_financial_file(
            uploaded_file_path,
            return_records_only=False
            )
            self.cached_last_file_payload = processed
            log.info(f"Uploaded file processed: {uploaded_file_path}")

        try:

        # Map tool names → actual tool functions
            tools_by_name = {
            calculate_financial_kpis_tool.name: calculate_financial_kpis_tool,
            generate_pdf_kpi_report_tool.name: generate_pdf_kpi_report_tool,
            }

        # Start message list with full chat history + current user query
            messages = self.chat_history.messages.copy()
            messages.append(HumanMessage(content=user_query))
            
            if self.cached_kpis_json:
                try:
                    kpis = json.loads(self.cached_kpis_json)
                    context = f"""
                === LOADED FINANCIAL DATA - THIS IS THE USER'S REAL DATA ===
                You MUST use this for all answers:
                File: {self.file_id}
                KPIs: {self.cached_kpis_json}
                DO NOT SAY "no data" – it's here!
                """
                    messages.insert(0, AIMessage(content=context))
                except json.JSONDecodeError:
                    log.warning("Failed to parse cached_kpis_json for injection")

            elif self.cached_last_file_payload:
                data = self.cached_last_file_payload.get("data", [])
                summary = self.cached_last_file_payload.get("financial_summary", {})
                context_msg = f"""
                === FINANCIAL FILE LOADED - RAW DATA AVAILABLE ===
                File: {self.file_id or 'uploaded file'}
                Summary: {len(self.cached_last_file_payload.get('data', []))} transactions
                Net total: {summary.get('net_total', 'N/A')}
                Use this context. Call calculate_financial_kpis_tool only if full KPIs are needed.
                """
                messages.insert(0, AIMessage(content=context_msg.strip()))

            # Agent loop
            agent_runnable = self.build_agent()
            response = agent_runnable.invoke({"messages": messages}) 

            iteration = 0
            max_iterations = 10
            while iteration < max_iterations:
                response = agent_runnable.invoke({"messages": messages})
                messages = response["messages"]
                last_message = messages[-1]
                if not hasattr(last_message, 'tool_calls') or not last_message.tool_calls:
                    ai_response = last_message.content
                    break
 

            # Execute all tool calls
                for tool_call in last_message.tool_calls:
                    tool_name = tool_call["name"]
                    tool_input = tool_call["args"]
                    tool_call_id = tool_call["id"]
 
                    tool = tools_by_name.get(tool_name)
                    if not tool:
                        tool_output = f"Tool {tool_name} not found"
                    else:
                        try:
                            tool_output = tool.invoke(tool_input)
                        except Exception as e:
                            tool_output = f"Error: {e}"

                # Add tool result back to messages
                        messages.append(ToolMessage(
                        content=str(tool_output),
                        tool_call_id=tool_call_id
                        ))
                    iteration += 1

            else:
                ai_response = "I couldn't complete the task after several attempts."
            
                                  
        # Save to SQL history
            self.chat_history.add_user_message(user_query)
            self.chat_history.add_ai_message(ai_response)

            return {
            "result": ai_response,
            "session_id": self.session_id
            }

        except Exception as e:
            log.exception(f"FinanceBot run error: {e}")
            return {"error": str(e)}

    

    

    