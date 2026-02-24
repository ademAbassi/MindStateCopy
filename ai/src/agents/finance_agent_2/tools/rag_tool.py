# ai/src/agents/finance_agent2/tools/rag_tool.py
"""
RAG tool for searching finance documents via Qdrant.
"""
from pydantic import BaseModel, Field
from langchain_core.tools import StructuredTool

from ..services.rag_service import FinanceRagService
from ..utils.logger import log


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

    for r in results:
        payload = r.get("payload") or {}
        text = payload.get("text", "")
        source = payload.get("source", "unknown")
        score = r.get("score", None)

        if score is not None:
            formatted_chunks.append(
                f"[{source}] (score={score:.3f})\n{text}"
            )
        else:
            formatted_chunks.append(f"[{source}]\n{text}")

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
