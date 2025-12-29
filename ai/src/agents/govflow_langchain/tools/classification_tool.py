"""
Classification Tool for GovFlow LangChain

Classifies government documents by department, type, and extracts fiscal information.
"""
import json
from typing import Optional
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

# Reuse existing prompts from govflow_langchain
from ai.src.agents.govflow_langchain.prompts import Prompt
# Use govflow_langchain's ChatOpenAI-based LLM service
from ai.src.agents.govflow_langchain.services.llm_service import llm_service



# OLD VERSION (preserved for reference):
# class ClassificationInput(BaseModel):
#     """Input schema for document classification"""
#     document_text: str = Field(
#         description="Full text content of the document to classify"
#     )
#     user_language: str = Field(
#         default="fr",
#         description="Language for response (fr/en/ar). Auto-detected if not specified."
#     )

# NEW VERSION (enhanced to detect user question language):
class ClassificationInput(BaseModel):
    """Input schema for document classification"""
    document_text: str = Field(
        description="Full text content of the document to classify"
    )
    user_language: str = Field(
        default="fr",
        description=(
            "CRITICAL: Language of the USER'S QUESTION (not the document). "
            "Detect from user's query: 'Classify' → 'en', 'Classifie/Résume' → 'fr', 'صنف' → 'ar'. "
            "This determines the response language."
        )
    )


def classify_document(document_text: str, user_language: str = "fr") -> str:
    """
    Classify a government document into department, type, and extract key information.
    
    This tool analyzes the document and returns:
    - Document type (invoice, report, memo, etc.)
    - Relevant department (Administrative, Fiscal & Accounting, HR, Legal, Other)
    - Author/origin if available
    - Activity sector and tax rate (for fiscal documents)
    
    Args:
        document_text: Full text of the document
        user_language: Language for the response (fr/en/ar)
    
    Returns:
        Natural language classification result in the specified language
    """
    print(f"[CLASSIFICATION TOOL] Classifying document (language: {user_language})")
    
    # Step 1: Get JSON classification using existing prompt
    cls_prompt = Prompt.classify_document(document_text)
    json_result = llm_service.call_llm_json(cls_prompt)
    
    print(f"[CLASSIFICATION TOOL] JSON result: {json.dumps(json_result, ensure_ascii=False)[:200]}...")
    
    # Step 2: Interpret JSON to natural language
    # Create a simple user query in the target language to guide interpretation
    user_query_map = {
        "fr": "Classifie ce document",
        "en": "Classify this document",
        "ar": "صنف هذا المستند"
    }
    user_query = user_query_map.get(user_language, "Classify this document")
    
    interp_prompt = Prompt.interpret_classification(
        user_query=user_query,
        json_output=json_result,
        previous_context=[]
    )
    
    natural_response = llm_service.call_llm(interp_prompt)
    
    print(f"[CLASSIFICATION TOOL] Natural response: {natural_response[:150]}...")
    
    # Return both natural language AND structured data
    # (Agent can use natural response, API can extract raw if needed)
    result = {
        "natural_response": natural_response,
        "classification": json_result
    }
    
    return json.dumps(result, ensure_ascii=False)



# OLD VERSION (preserved for reference):
# classification_tool = StructuredTool.from_function(
#     name="classify_document",
#     description=(
#         "Classify a government document by analyzing its content. "
#         "Returns the document type (invoice, report, memo, etc.), "
#         "the relevant department (Administrative, Fiscal & Accounting, HR, Legal, Other), "
#         "and additional fiscal information if applicable (activity sector, tax rate). "
#         "Use this when user asks to classify, categorize, or identify document type."
#     ),
#     func=classify_document,
#     args_schema=ClassificationInput,
#     return_direct=False  # Let agent process the result
# )

# NEW VERSION (enhanced to explicitly instruct agent to detect user question language):
classification_tool = StructuredTool.from_function(
    name="classify_document",
    description=(
        "Classify a government document by analyzing its content. "
        "Returns the document type (invoice, report, memo, etc.), "
        "the relevant department (Administrative, Fiscal & Accounting, HR, Legal, Other), "
        "and additional fiscal information if applicable (activity sector, tax rate). "
        "IMPORTANT: Detect the user's question language (en/fr/ar) and pass it to user_language parameter. "
        "Use this when user asks to classify, categorize, or identify document type."
    ),
    func=classify_document,
    args_schema=ClassificationInput,
    return_direct=False  # Let agent process the result
)
