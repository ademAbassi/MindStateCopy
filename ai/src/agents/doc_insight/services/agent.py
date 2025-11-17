from ai.src.agents.doc_insight.prompts import Prompt
from ai.src.agents.doc_insight.services.llm_service import llm_service
from ai.src.agents.doc_insight.utils.logger import log
from ai.src.agents.doc_insight.config.settings import settings 
from langchain_core.messages import HumanMessage, AIMessage
from langchain_community.chat_message_histories import SQLChatMessageHistory

class ConversationalDocInsightAgent:
    """
    Conversational document insight agent with SQL-based persistent memory.
    Mimics LangGraph's memory pattern using SQLChatMessageHistory.
    """

    def __init__(self, document_markdown, engine, internal_rules=None, session_id="default_session"):
        self.llm_service = llm_service
        self.document_markdown = document_markdown
        self.internal_rules = internal_rules
        self.session_id = session_id

        # Create SQL-based persistent chat history
        self.chat_history = SQLChatMessageHistory(
            session_id=session_id,
            connection=engine,
            table_name="history"
        )

        log.info(f"Initialized SQLChatMessageHistory for session: {session_id}")

    def load_context(self, document_markdown, internal_rules=None):
        """Load or update the context (document + rules)."""
        self.document_markdown = document_markdown
        self.internal_rules = internal_rules
        log.info("Context loaded for ConversationalDocInsightAgent")

    def run(self, user_query: str):
        """Run the agent with persistent SQL-based memory."""
        try:
            if not self.document_markdown:
                raise ValueError("Document not loaded. Please use `load_context()` before running.")

            log.info(f"Running document insight agent with query: {user_query}")

            # Step 1: Get all prior messages
            messages = self.chat_history.messages.copy()
            messages.append(HumanMessage(content=user_query))

            # Step 2: Determine intent (task classification)
            classification_prompt = Prompt.classify_query(user_query, self.chat_history)
            task = self.llm_service.call_llm(classification_prompt)
            log.info(f"Identified task: {task}")

            # Step 3: Build the right prompt based on the task
            if task == "summarization":
                prompt = Prompt.summarization(self.document_markdown)
                json_result = self.llm_service.call_llm_json(prompt)
                summary_prompt = Prompt.interpret_json_summary(json_result, self.chat_history)
                ai_response = self.llm_service.call_llm(summary_prompt)

            elif task == "insight_extraction":
                prompt = Prompt.insight_extraction(self.document_markdown)
                json_result = self.llm_service.call_llm(prompt)
                report_prompt = Prompt.interpret_extracted_insights(json_result, self.chat_history)
                ai_response = self.llm_service.call_llm(report_prompt)

            elif task == "compliance_check":
                if not self.internal_rules:
                    raise ValueError("Internal rules must be loaded for compliance checks.")
                prompt = Prompt.compliance_check(self.document_markdown, self.internal_rules, self.chat_history)
                ai_response = self.llm_service.call_llm(prompt)

            else:
                prompt = Prompt.other_tasks(user_query, self.document_markdown, self.chat_history)
                ai_response = self.llm_service.call_llm(prompt)

            # Step 4: Persist memory (clear and re-add all messages)
            self.chat_history.clear()
            for msg in messages:
                self.chat_history.add_message(msg)

            from langchain_core.messages import AIMessage
            self.chat_history.add_message(AIMessage(content=ai_response))

            log.info(f"Response saved to persistent memory for session {self.session_id}")

            # Step 5: Return structured output
            return {
                "task": task,
                "result": ai_response,
                "session_id": self.session_id
            }

        except Exception as e:
            log.exception("Agent execution failed: %s", e)
            return {"error": str(e)}
