# ai/src/agents/finance_agent2/tools/rag_tool.py
"""
RAG tool for searching finance documents.
"""
from typing import Optional
from langchain_core.tools import tool

from ..config import RAG_COLLECTION_NAME
from ..utils.logger import log


@tool
def search_finance_docs(
    query: str,
    top_k: int = 5
) -> str:
    """
    Search internal finance documentation for relevant information.
    
    Use this tool when the user asks about:
    - Financial policies and procedures
    - Compliance requirements
    - Internal financial guidelines
    - Accounting standards
    - Budgeting rules
    
    Args:
        query: The search query describing what information is needed
        top_k: Number of results to return (default: 5)
        
    Returns:
        Relevant document excerpts or "No relevant documents found"
    """
    log.info(f"[RAG_TOOL] Searching finance docs: {query}, top_k={top_k}")
    
    try:
        # TODO: Implement vector search against Qdrant
        # For now, return a placeholder
        
        log.info(f"[RAG_TOOL] Search completed for: {query}")
        return "No relevant documents found. The RAG system is pending implementation."
        
    except Exception as e:
        log.error(f"[RAG_TOOL] Search failed: {str(e)}")
        return f"Search failed: {str(e)}"


# Export the tool
rag_tool = search_finance_docs
