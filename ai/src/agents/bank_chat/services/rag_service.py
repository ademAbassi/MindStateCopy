# ai\src\agents\bank_chat\services\rag_service.py
from ..config import BANK_CHAT_EMBEDDING_DIM
from ..utils.logger import log
from ..utils.embeddings import get_embedding_model

from ai.src.clients.vector.qdrant_storage import search_vector


_embeddings = get_embedding_model()


class RagService:
    """RAG retrieval service using Qdrant + provider-agnostic embeddings."""

    @classmethod
    def _embed_query(cls, query: str) -> list[float]:
        """
        Embed a query using the provider-agnostic embeddings interface.
        Includes heavy debugging to detect incorrect vector sizes.
        """

        log.info(f"[RAG_SERVICE] Embedding query: {query[:50]}...")

        # Returns a single list[float]
        emb = _embeddings.embed_query(query)

        # Dimension validation
        if len(emb) != BANK_CHAT_EMBEDDING_DIM:
            raise ValueError(
                f"❌ INVALID EMBEDDING DIMENSION: expected {BANK_CHAT_EMBEDDING_DIM} but got {len(emb)}\n"
                f"Check your embedding provider and model configuration."
            )

        return emb


    @classmethod
    def search(cls, query: str, limit: int = 5) -> list[dict]:
        """
        Search Qdrant:
        1. Embed query
        2. Perform vector search
        """
        log.info(f"[RAG_SERVICE] Performing RAG search for query: {query[:50]}...")

        query_vec = cls._embed_query(query)

        results = search_vector(query_vec, limit=limit, dimension=BANK_CHAT_EMBEDDING_DIM)
        log.info(f"[RAG_SERVICE] Retrieved {len(results)} results from Qdrant")

        return results
