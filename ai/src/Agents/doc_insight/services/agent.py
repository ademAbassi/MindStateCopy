# from langchain.memory import ConversationBufferMemory
from src.agents.doc_insight.services.llm_service import llm_service
from src.agents.doc_insight.utils.logger import log
from src.agents.doc_insight.prompts import Prompt

class ConversationalDocInsightAgent:
    """Conversational agent that can summarize, extract insights, or check compliance from documents."""

    def __init__(self, document_markdown, internal_rules = None):
        self.llm_service = llm_service
        # self.memory = ConversationBufferMemory(memory_key="chat_history", return_messages=True)

        # Persistent context
        self.document_markdown = document_markdown
        self.internal_rules = internal_rules

    def load_context(self, document_markdown: str, internal_rules: str = None):
        """Load the main document and (optionally) internal rules once per session."""
        self.document_markdown = document_markdown
        self.internal_rules = internal_rules
        log.info("Document and rules context loaded into memory.")

    def run(self, user_query: str):
        """
        Main entry point for conversation with memory.
        - Detects user intent
        - Builds the right prompt using stored context
        - Calls LLM and updates memory
        """

        # Step 1: Check document availability
        if not self.document_markdown:
            raise ValueError("No document loaded. Use `load_context()` before calling `run()`.")

        log.info(f"User query received: {user_query}")

        # Step 2: Identify which task to run
        classification_prompt = Prompt.classify_query(user_query)
        task = self.llm_service.call_llm_json(classification_prompt)
        log.info(f"Identified task: {task}")

        # Step 3: Generate appropriate prompt
        if task == "summarization":
            prompt = Prompt.summarization(self.document_markdown)
            json_result = self.llm_service.call_llm_json(prompt)
            summary_prompt = Prompt.interpret_json_summary(json_result)
            result = self.llm_service.call_llm(summary_prompt)

        elif task == "insight_extraction":
            prompt = Prompt.insight_extraction(self.document_markdown)
            json_result = self.llm_service.call_llm(prompt)  # may return JSON or CSV string
            report_prompt = Prompt.interpret_extracted_insights(json_result)
            result = self.llm_service.call_llm(report_prompt)

        elif task == "compliance_check":
            if not self.internal_rules:
                raise ValueError("Internal rules must be loaded for compliance check.")
            prompt = Prompt.compliance_check(self.document_markdown, self.internal_rules)
            result = self.llm_service.call_llm(prompt)

        else:
            raise ValueError(f"Unknown task: {task}")

        # Step 4: Save interaction to memory
        # self.memory.save_context({"user": user_query}, {"assistant": str(result)})
        # log.info("Interaction saved in conversation memory.")

        return {"task": task, "result": result}

    # def continue_conversation(self, user_query: str):
    #     """
    #     Handle follow-up questions using memory context.
    #     - Uses past document context and chat history.
    #     """
    #     if not self.document_markdown:
    #         raise ValueError("No document context available for follow-up question.")

    #     history_str = "\n".join(
    #         [f"User: {m.content}" if m.type == "human" else f"Assistant: {m.content}" for m in self.memory.chat_memory.messages]
    #     )

    #     prompt = f"""
    #     You are continuing a conversation with a user about a document previously analyzed.

    #     # Document Context
    #     {self.document_markdown[:2000]}  # limit for efficiency

    #     # Conversation History
    #     {history_str}

    #     # New Question
    #     {user_query}

    #     Based on the conversation and the document context, answer naturally and professionally.
    #     """
    #     response = self.llm_service.call_llm(prompt)
    #     self.memory.save_context({"user": user_query}, {"assistant": response})
    #     return response

    # def reset_memory(self):
    #     """Clear conversation memory (useful for a new document)."""
    #     self.memory.clear()
    #     self.document_markdown = None
    #     self.internal_rules = None
    #     log.info("Conversation memory and context reset.")
