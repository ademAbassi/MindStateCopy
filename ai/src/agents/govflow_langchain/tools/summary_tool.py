"""
Summary Tool for GovFlow LangChain

Generates comprehensive summaries of government documents.
"""
import json
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from ai.src.agents.govflow_langchain.prompts import Prompt
from ai.src.agents.govflow_langchain.services.llm_service import llm_service


class SummaryInput(BaseModel):
    """Input schema for document summarization"""
    document_text: str = Field(
        description="Full text content of the document to summarize"
    )
    user_language: str = Field(
        default="fr",
        description="Language for summary (fr/en/ar)"
    )


def summarize_document(document_text: str, user_language: str = "fr") -> str:
    """
    Generate a comprehensive summary of a government document.
    
    This tool creates a structured summary including:
    - Global summary (main points and purpose)
    - Key sections if applicable
    
    Args:
        document_text: Full text of the document
        user_language: Language for the summary (fr/en/ar)
    
    Returns:
        Natural language summary in the specified language
    """
    print(f"[SUMMARY TOOL] Summarizing document (language: {user_language})")
    
    # Create user query in target language to guide summarization
    user_query_map = {
        "fr": "Fais un résumé de ce document",
        "en": "Summarize this document",
        "ar": "لخص هذا المستند"
    }
    user_query = user_query_map.get(user_language, "Summarize this document")
    
    # Step 1: Get JSON summary using existing prompt
    sum_prompt = Prompt.summarize_document(document_text, user_query)
    summary_json = llm_service.call_llm_json(sum_prompt)
    
    print(f"[SUMMARY TOOL] Summary JSON: {json.dumps(summary_json, ensure_ascii=False)[:200]}...")
    
    # Step 2: Extract global summary (already in natural language)
    global_summary = summary_json.get("global_summary", "")
    
    # Return summary with structure
    result = {
        "summary": global_summary,
        "raw": summary_json
    }
    
    return json.dumps(result, ensure_ascii=False)


# Create the LangChain tool
summary_tool = StructuredTool.from_function(
    name="summarize_document",
    description=(
        "Generate a detailed summary of a government document. "
        "Returns a comprehensive overview including main points, purpose, and key information. "
        "Use this when user asks for summary, résumé, overview, or main points."
    ),
    func=summarize_document,
    args_schema=SummaryInput,
    return_direct=False
)
