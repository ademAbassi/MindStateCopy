# ai/src/agents/finance_agent2/rag/ingest.py
"""
Document ingestion module for Finance Agent RAG system.

This module handles:
- PDF file parsing (using PyPDFLoader)
- Text chunking with token-based splitter
- OpenAI embedding generation
- Vector store (Qdrant) insertion
"""
import os
from pathlib import Path
from typing import List, Dict, Any, Optional

from dotenv import load_dotenv
from langchain_community.document_loaders import PyPDFLoader
from langchain_text_splitters import TokenTextSplitter
from openai import OpenAI

from ..config import RAG_COLLECTION_NAME, TEMP_DIR
from ..utils.logger import log
from ai.src.clients.vector.qdrant_storage import insert_vectors

load_dotenv()

# ── Embedding configuration ──────────────────────────────────────────────────
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "text-embedding-3-small")
CHUNK_SIZE = 800
CHUNK_OVERLAP = 200
EMBEDDING_BATCH_SIZE = 32

_client = OpenAI(api_key=OPENAI_API_KEY)


# ── Embedding helper ─────────────────────────────────────────────────────────
def embed_texts(texts: List[str]) -> List[List[float]]:
    """
    Embed a batch of texts using the OpenAI embeddings API.
    Returns a list of embedding vectors.
    """
    vectors: List[List[float]] = []

    for i in range(0, len(texts), EMBEDDING_BATCH_SIZE):
        batch = texts[i : i + EMBEDDING_BATCH_SIZE]

        response = _client.embeddings.create(
            model=EMBEDDING_MODEL,
            input=batch,
        )

        for item in response.data:
            vectors.append(item.embedding)

    log.info(f"[INGEST] Embedded {len(vectors)} chunks using {EMBEDDING_MODEL}")
    return vectors


# ── PDF ingestion ─────────────────────────────────────────────────────────────
def ingest_pdf(file_path: Path, filename: str = None) -> Dict[str, Any]:
    """
    Ingest a PDF: parse → chunk → embed → store in Qdrant.

    Args:
        file_path: Path to the PDF file (can be a temporary file).
        filename:  Original filename to use as ``source`` in Qdrant.
                   Falls back to file_path.name when not provided.

    Returns:
        Dict with ingestion result metadata.
    """
    source_name = filename or file_path.name

    log.info(f"[INGEST] Loading PDF: {source_name} …")

    # 1. Load pages
    loader = PyPDFLoader(str(file_path))
    docs = loader.load()

    if not docs:
        log.warning(f"[INGEST] No pages found in {source_name}")
        return {
            "success": False,
            "filename": source_name,
            "chunks_created": 0,
            "message": "No content could be extracted from the PDF.",
        }

    # 2. Split into token-based chunks
    splitter = TokenTextSplitter(
        chunk_size=CHUNK_SIZE,
        chunk_overlap=CHUNK_OVERLAP,
        encoding_name="cl100k_base",
    )
    chunks = splitter.split_documents(docs)
    log.info(f"[INGEST] Split into {len(chunks)} chunks")

    if not chunks:
        return {
            "success": False,
            "filename": source_name,
            "chunks_created": 0,
            "message": "PDF has no extractable text content.",
        }

    texts = [c.page_content for c in chunks]

    # 3. Generate embeddings
    vectors = embed_texts(texts)

    # 4. Build payloads
    payloads = []
    for idx, text in enumerate(texts):
        payloads.append(
            {
                "source": source_name,
                "chunk_index": idx,
                "text": text,
                "agent": "finance_agent_v2",
            }
        )

    # 5. Upsert into Qdrant
    insert_vectors(vectors, payloads)
    log.info(f"[INGEST] ✅ Successfully ingested {source_name} ({len(chunks)} chunks) into Qdrant")

    return {
        "success": True,
        "filename": source_name,
        "chunks_created": len(chunks),
        "message": f"Successfully ingested {source_name} with {len(chunks)} chunks.",
    }
