"""
General Q&A Tool for GovFlow LangChain

Answers general questions about documents, processes, or government workflows.
"""
import json
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from ai.src.agents.govflow_langchain.prompts import Prompt
from ai.src.agents.govflow_langchain.services.llm_service import llm_service


class GeneralQAInput(BaseModel):
    """Input schema for general questions"""
    question: str = Field(
        description="User's question about documents, processes, or workflows"
    )
    context: str = Field(
        default="",
        description="Additional context (document text, previous conversation)"
    )


def answer_general_question(question: str, context: str = "") -> str:
    """
    Answer general questions about documents, government processes, or workflows.
    
    Use this for:
    - General questions not related to specific tools
    - Explanations or clarifications
    - Follow-up questions
    - Process guidance
    
    Args:
        question: User's question
        context: Additional context (document, history)
    
    Returns:
        Natural language answer in user's language
    """
    print(f"[GENERAL QA TOOL] Question: {question[:100]}...")
    
    # Use existing "other_tasks" prompt
    prompt = Prompt.other_tasks(
        user_query=question,
        document_markdown=context,
        previous_context=[]
    )
    
    answer = llm_service.call_llm(prompt)
    
    print(f"[GENERAL QA TOOL] Answer: {answer[:150]}...")
    
   # Return simple answer
    result = {
        "answer": answer
    }
    
    return json.dumps(result, ensure_ascii=False)


# Create the LangChain tool
general_qa_tool = StructuredTool.from_function(
    name="answer_question",
    description=(
        "Answer general questions about documents, government processes, or workflows. "
        "Use for questions that don't require specific tools like classification, "
        "summary, company search, or tax control. Handles explanations, clarifications, "
        "and follow-up questions."
    ),
    func=answer_general_question,
    args_schema=GeneralQAInput,
    return_direct=False
)
