# ai/src/agents/finance_agent/services/agent_r.py
from langchain_openai import ChatOpenAI
import json
from typing import Optional, Tuple
from langchain_core.messages import HumanMessage, ToolMessage, AIMessage
from langchain_community.chat_message_histories import SQLChatMessageHistory
from langchain.agents import create_agent

from ..services.file_service import FileService
from ..services.kpi_service import KpiService
from ..prompts import Prompt
from ..utils.logger import log
from ..utils.schema_utils import get_schema_description
from ..config.settings import settings
from ..tools.kpi import calculate_financial_kpis_tool
from ..tools.pdf import generate_pdf_kpi_report_tool
from ..tools.dynamic_kpi import calculate_custom_kpi_tool
from ai.src.data.db import engine


class FinanceBotAgent:
    def __init__(self, file_id: str, session_id: str = "default_finance_session"):
        self.file_id = file_id
        self.session_id = session_id
        self.file_path = None

        # Services
        self.file_service = FileService()
        self.kpi_service = KpiService()

        # Chat history
        self.chat_history = SQLChatMessageHistory(
            session_id=session_id,
            connection=engine,
            table_name="financebot_history"
        )

        log.info(f"FinanceBot initialized → file_id='{file_id}', session='{session_id}'")

    def load_context(self, session_id: Optional[str] = None, include_kpis: bool = True, sheet_name: str = "Sheet1") -> \
    Tuple[dict, dict]:
        """Download from MinIO, process, and return payload + KPIs (store to in-memory for session via session_service)"""
        session_id = session_id or self.session_id

        if not self.file_id:
            raise ValueError("No file_id provided to load context")

        # Download file
        self.file_path = self.file_service.load_from_storage(
            object_name_or_url=self.file_id,
            bucket_name="mindstate"
        )

        # Process file
        raw_payload = self.file_service.process_financial_file(
            file_path=self.file_path,
            sheet_name=sheet_name,
            return_records_only=False
        )

        log.info(f"Raw payload type from process_financial_file: {type(raw_payload)}")

        # Handle JSON string case
        if isinstance(raw_payload, str):
            try:
                payload = json.loads(raw_payload)
                log.info("Parsed JSON string payload → dict")
            except json.JSONDecodeError as e:
                raise ValueError(f"Invalid JSON from process_financial_file: {e}")
        else:
            payload = raw_payload

        if not isinstance(payload, dict):
            raise ValueError(f"Expected dict from process_financial_file, got {type(payload)}")

        records = payload.get("data", [])
        # Calculate KPIs
        kpis = {}
        if include_kpis and records:
            kpis_result = self.kpi_service.calculate_kpis(records)
            if isinstance(kpis_result, str):
                kpis = json.loads(kpis_result) if kpis_result.strip() else {}
            else:
                kpis = kpis_result or {}

        log.info(f"Context loaded and cached in agent for session_id={session_id}")

        return payload, kpis

    def build_agent(self):
        """Create ReAct agent customized for this session (e.g., for traceability)"""
        try:
            log.info(f"Building agent for session={self.session_id}")

            llm = ChatOpenAI(
                model="gpt-4o-mini",
                api_key=settings.OPENAI_API_KEY_INSIGHT,
                temperature=0
            )
            
            # Include all tools: standard KPIs, custom KPIs, and PDF generation
            tools = [
                calculate_financial_kpis_tool,  # Standard hardcoded KPIs
                calculate_custom_kpi_tool,      # NEW: Dynamic custom KPIs
                generate_pdf_kpi_report_tool
            ]

            # Get schema description for context
            schema_description = get_schema_description()
            
            # Customize prompt with schema awareness
            custom_prompt = Prompt.system_prompt(schema_description=schema_description)
            custom_prompt += f"\n\n🔑 Session ID for traceability: {self.session_id}"
            custom_prompt += f"\n📁 File ID: {self.file_id}"

            agent = create_agent(llm, tools, system_prompt=custom_prompt)
            log.info(f"Agent built successfully with {len(tools)} tools for session={self.session_id}")
            return agent
        except Exception as e:
            log.exception(f"Failed to build agent for session={self.session_id}: {e}")
            raise

    def run(self, user_query: str, session_id: Optional[str] = None, uploaded_file_path: Optional[str] = None,
            sheet_name: str = "Sheet1"):
        """Main entry – process query with session-based data"""
        session_id = session_id or self.session_id

        # 1. History (handled by Langchain – separate table)
        chat_history = SQLChatMessageHistory(
            session_id=session_id,
            connection=engine,
            table_name="finance_agent"
        )
        messages = chat_history.messages.copy()
        messages.append(HumanMessage(content=user_query))

        # 2. Get data for this session
        # Try to use cached data from agent first
        payload = getattr(self, 'cached_last_file_payload', None)
        kpis = getattr(self, 'cached_kpis_json', None)
        
        if not payload:
            if uploaded_file_path:
                log.info(f"Processing upload for session={session_id}: {uploaded_file_path}")
                raw = self.file_service.process_financial_file(
                    file_path=uploaded_file_path,
                    sheet_name=sheet_name,
                    return_records_only=False
                )
                if isinstance(raw, str):
                    raw = json.loads(raw)
                if not isinstance(raw, dict):
                    raise ValueError(f"Invalid payload from upload: {type(raw)}")

                payload = raw
                records = payload.get("data", [])
                kpis = self.kpi_service.calculate_kpis(records) if records else {}
                if isinstance(kpis, str):
                    kpis = json.loads(kpis) if kpis.strip() else {}
                
                # Cache in agent for subsequent requests
                self.cached_last_file_payload = payload
                self.cached_kpis_json = kpis
            else:
                log.info(f"No data for session={session_id} → loading from MinIO")
                payload, kpis = self.load_context(session_id, sheet_name=sheet_name)

        # 3. Inject context
        try:
            if kpis:
                context_msg = f"""
=== LOADED FINANCIAL DATA FOR SESSION {session_id} ===
File: {uploaded_file_path or self.file_id or 'cached'}
Total transactions: {kpis.get('total_transactions', 'N/A'):,}
Total revenue: {kpis.get('total_revenue', 0):,} LYD
Total expenses: {kpis.get('total_expenses', 0):,} LYD
Net profit: {kpis.get('net_profit', 0):,} LYD
Profit margin: {kpis.get('profit_margin_percent', 0):.2f}%
Average transaction: {kpis.get('average_transaction_size', 0):,} LYD
YTD profit: {kpis.get('ytd_profit', 0):,} LYD
MTD profit: {kpis.get('mtd_profit', 0):,} LYD
Calculation date: {kpis.get('calculation_date', 'N/A')}

Transactions (list of dicts):
{json.dumps(payload.get('data', []), default=str)}
                """
            else:
                context_msg = f"""
=== FINANCIAL FILE LOADED FOR SESSION {session_id} ===
Transactions count: {len(payload.get('data', []))}
Full data:
{json.dumps(payload.get('data', []), default=str)}
                """
            messages.insert(0, AIMessage(content=context_msg.strip()))
        except Exception as e:
            log.exception(f"Context injection failed for session={session_id}: {e}")
            messages.insert(0, AIMessage(content="Financial data is loaded but context injection failed."))

        # 4. Agent loop
        tools_by_name = {
            calculate_financial_kpis_tool.name: calculate_financial_kpis_tool,
            calculate_custom_kpi_tool.name: calculate_custom_kpi_tool,  # NEW: Add custom KPI tool
            generate_pdf_kpi_report_tool.name: generate_pdf_kpi_report_tool,
        }

        agent_runnable = self.build_agent()

        try:
            iteration = 0
            max_iterations = 10
            while iteration < max_iterations:
                response = agent_runnable.invoke({"messages": messages})
                messages = response["messages"]
                last_message = messages[-1]

                if not hasattr(last_message, 'tool_calls') or not last_message.tool_calls:
                    ai_response = last_message.content
                    break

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

                    messages.append(ToolMessage(
                        content=str(tool_output),
                        tool_call_id=tool_call_id
                    ))
                iteration += 1

            else:
                ai_response = "I couldn't complete the task after several attempts."

            # Save history
            chat_history.add_user_message(user_query)
            chat_history.add_ai_message(ai_response)

            return {
                "task": "chat",
                "result": {
                    "response": ai_response
                },
                "session_id": session_id
            }

        except Exception as e:
            log.exception(f"FinanceBot run error for session={session_id}: {e}")
            return {"error": str(e)}
