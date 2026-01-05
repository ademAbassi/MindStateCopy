# ai\src\agents\bank_chat\services\rag_service.py


import os
from dotenv import load_dotenv
from openai import OpenAI

from ai.src.clients.vector.qdrant_storage import search_vector
from ai.src.agents.bank_chat.utils.logger import log

load_dotenv()

# --------------------------------------------------------
# Load environment variables safely
# --------------------------------------------------------
RAW_MODEL = os.getenv("EMBEDDING_MODEL")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_BANK_CHAT")

# Enforce correct embedding model
EMBEDDING_MODEL = RAW_MODEL if RAW_MODEL else "text-embedding-3-small"



_client = OpenAI(api_key=OPENAI_API_KEY)


class RagService:
    """RAG retrieval service using Qdrant + OpenAI embeddings."""

    @classmethod
    def _embed_query(cls, query: str) -> list[float]:
        """
        Embed a query using OpenAI's embedding endpoint.
        Includes heavy debugging to detect incorrect vector sizes.
        """

        log.info(f"[RAG_SERVICE] Embedding query: {query[:50]}...")

        response = _client.embeddings.create(
            model=EMBEDDING_MODEL,
            input=query,
        )



        # Detect multi-output (should never happen for short queries)
        if len(response.data) != 1:
            raise ValueError(
                f"❌ ERROR: OpenAI returned {len(response.data)} embeddings for a single query! "
                f"This will break Qdrant dimension requirements."
            )

        emb = response.data[0].embedding

        # Dimension validation: Qdrant expects 1536
        if len(emb) != 1536:
            raise ValueError(
                f"❌ INVALID EMBEDDING DIMENSION: expected 1536 but got {len(emb)}\n"
                f"Check your model → EMBEDDING_MODEL={EMBEDDING_MODEL}\n"
                f"This is why Qdrant complained about 'expected 1536, got 3072'."
            )

        return emb

    # --------------------------------------------------------
    @classmethod
    def search(cls, query: str, limit: int = 5) -> list[dict]:
        """
        Search Qdrant:
        1. Embed query
        2. Perform vector search
        """
        log.info(f"[RAG_SERVICE] Performing RAG search for query: {query[:50]}...")

        query_vec = cls._embed_query(query)

        # Now query Qdrant
        results = search_vector(query_vec, limit=limit)

        log.info(f"[RAG_SERVICE] Retrieved {len(results)} results from Qdrant")
        return results
