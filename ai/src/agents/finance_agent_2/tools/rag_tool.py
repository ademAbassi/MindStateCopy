# ai/src/agents/finance_agent2/tools/rag_tool.py
"""
RAG tool for searching finance documents via Qdrant.
"""
from typing import Dict, List
from pydantic import BaseModel, Field
from langchain_core.tools import StructuredTool

from ..services.rag_service import FinanceRagService
from ..utils.logger import log
from .finance_tool import get_current_conversation


# ── RAG source tracking (mirrors chart_tool pattern) ─────────────────
_rag_source_storage: Dict[str, List[Dict[str, str]]] = {}


def get_rag_sources(conversation_id: str) -> List[Dict[str, str]]:
    """Get and clear stored RAG sources for a conversation."""
    return _rag_source_storage.pop(conversation_id, [])


def clear_rag_sources(conversation_id: str) -> None:
    """Clear RAG sources for a conversation."""
    _rag_source_storage.pop(conversation_id, None)


class FinanceRagQuery(BaseModel):
    query: str = Field(
        ...,
        description=(
            "User's question about financial documentation, policies, "
            "accounting standards, budgeting rules, compliance requirements, "
            "or any other internal finance-related information."
        ),
    )


def rag_lookup(query: str) -> str:
    """
    Use semantic search over ingested finance PDFs (stored in Qdrant) to
    retrieve relevant chunks and return them as formatted context.
    """
    log.info(f"[RAG_TOOL] Searching finance docs: {query[:80]}…")
    results = FinanceRagService.search(query)

    if not results:
        log.info("[RAG_TOOL] No results found")
        return "No relevant information found in the internal finance documentation."

    formatted_chunks: list[str] = []
    unique_sources: Dict[str, float] = {}  # filename -> best score

    for r in results:
        payload = r.get("payload") or {}
        text = payload.get("text", "")
        source = payload.get("source", "unknown")
        score = r.get("score", None)

        # Track unique sources with best score
        if source not in unique_sources or (score and score > unique_sources.get(source, 0)):
            unique_sources[source] = score or 0

        if score is not None:
            formatted_chunks.append(
                f"[{source}] (score={score:.3f})\n{text}"
            )
        else:
            formatted_chunks.append(f"[{source}]\n{text}")

    # Store sources for the current conversation
    conversation_id = get_current_conversation()
    if conversation_id and unique_sources:
        sources_list = [{"filename": fn} for fn in unique_sources.keys()]
        _rag_source_storage[conversation_id] = sources_list
        log.info(f"[RAG_TOOL] Stored {len(sources_list)} unique sources for conversation {conversation_id}")

    log.info(f"[RAG_TOOL] Found {len(formatted_chunks)} relevant chunks")
    return "\n\n---\n\n".join(formatted_chunks)


rag_tool = StructuredTool(
    name="search_finance_docs",
    description=(
        "Search internal finance documentation (PDFs ingested into Qdrant) "
        "about financial policies, procedures, compliance requirements, "
        "accounting standards, budgeting rules, and internal guidelines. "
        "Use this tool when the user asks about information that may be "
        "in their uploaded PDF documents."
    ),
    func=rag_lookup,
    args_schema=FinanceRagQuery,
)
