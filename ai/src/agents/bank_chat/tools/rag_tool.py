# src/agents/bank_chat/tools/rag_tool.py

from pydantic import BaseModel, Field
from langchain_core.tools import StructuredTool

from ai.src.agents.bank_chat.services.rag_service import RagService


class RagQuery(BaseModel):
    query: str = Field(
        ...,
        description=(
            "User's question about bank products, services, fees, limits, "
            "regulations, or internal documentation."
        ),
    )


def rag_lookup(query: str) -> str:
    """
    Use semantic search over ingested bank PDFs (stored in Qdrant) to
    retrieve relevant chunks and return them as a formatted string.
    """
    results = RagService.search(query)

    if not results:
        return "No relevant information found in the internal bank documentation."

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

    return "\n\n---\n\n".join(formatted_chunks)


rag_tool = StructuredTool(
    name="search_bank_docs",
    description=(
        "Search internal bank documentation (PDFs ingested into Qdrant) "
        "about products, services, fees, limits, and regulations."
    ),
    func=rag_lookup,
    args_schema=RagQuery,
)
