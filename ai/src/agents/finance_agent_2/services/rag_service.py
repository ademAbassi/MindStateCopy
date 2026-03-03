# ai/src/agents/finance_agent2/services/rag_service.py
"""
RAG (Retrieval Augmented Generation) service for finance documents.
Handles embedding queries and searching Qdrant.
"""
import os
from typing import List, Dict, Any, Optional

from dotenv import load_dotenv
from openai import OpenAI

from ..config import RAG_COLLECTION_NAME
from ..utils.logger import log
from ai.src.clients.vector.qdrant_storage import search_vector

load_dotenv()

RAW_MODEL = os.getenv("EMBEDDING_MODEL")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")

# Enforce correct embedding model
EMBEDDING_MODEL = RAW_MODEL if RAW_MODEL else "text-embedding-3-small"

_client = OpenAI(api_key=OPENAI_API_KEY)


class FinanceRagService:
    """RAG retrieval service using Qdrant + OpenAI embeddings for finance docs."""

    @classmethod
    def _embed_query(cls, query: str) -> List[float]:
        """
        Embed a query using OpenAI's embedding endpoint.
        Includes validation to detect incorrect vector sizes.
        """
        log.info(f"[RAG_SERVICE] Embedding query: {query[:80]}…")

        response = _client.embeddings.create(
            model=EMBEDDING_MODEL,
            input=query,
        )

        if len(response.data) != 1:
            raise ValueError(
                f"OpenAI returned {len(response.data)} embeddings for a single query!"
            )

        emb = response.data[0].embedding

        # Dimension validation (text-embedding-3-small → 1536)
        if len(emb) != 1536:
            raise ValueError(
                f"INVALID EMBEDDING DIMENSION: expected 1536 but got {len(emb)}.\n"
                f"Check EMBEDDING_MODEL={EMBEDDING_MODEL}"
            )

        return emb

    @classmethod
    def search(cls, query: str, limit: int = 5) -> List[Dict[str, Any]]:
        """
        Perform a RAG search:
        1. Embed the query
        2. Vector search in Qdrant
        """
        log.info(f"[RAG_SERVICE] Performing RAG search for: {query[:80]}…")

        query_vec = cls._embed_query(query)
        results = search_vector(query_vec, limit=limit)

        log.info(f"[RAG_SERVICE] Retrieved {len(results)} results from Qdrant")
        return results
