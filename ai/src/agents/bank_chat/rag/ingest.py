# src/agents/bank_chat/rag/ingest.py

import os
from pathlib import Path

from dotenv import load_dotenv
from langchain_community.document_loaders import PyPDFLoader
from langchain_text_splitters import TokenTextSplitter
from openai import OpenAI

from ai.src.agents.bank_chat.config import DOCUMENTS_DIR, CHUNK_SIZE, CHUNK_OVERLAP
from ai.src.clients.vector.qdrant_storage import insert_vectors
from ai.src.agents.bank_chat.utils.logger import log

load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_BANK_CHAT")
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "text-embedding-3-small")
EMBEDDING_BATCH_SIZE = 32

client = OpenAI(api_key=OPENAI_API_KEY)


def embed_texts(texts: list[str]) -> list[list[float]]:
    """
    Embed a batch of texts using the new OpenAI client.
    Returns a list of embedding vectors (list[float]).
    """
    vectors: list[list[float]] = []

    for i in range(0, len(texts), EMBEDDING_BATCH_SIZE):
        batch = texts[i : i + EMBEDDING_BATCH_SIZE]

        response = client.embeddings.create(
            model=EMBEDDING_MODEL,
            input=batch,
        )

        for item in response.data:
            vectors.append(item.embedding)

    return vectors


def ingest_pdf(file_path: Path, filename: str = None):
    """
    Ingest a PDF from file path (temporary file downloaded from MinIO).
    
    Args:
        file_path: Path to PDF file (can be temporary file)
        filename: Original filename to use as source in Qdrant (if None, uses file_path.name)
    """
    # Use provided filename or extract from path
    source_name = filename if filename else file_path.name
    
    log.info(f"[INGEST] Loading {source_name}...")

    loader = PyPDFLoader(str(file_path))
    docs = loader.load()

    splitter = TokenTextSplitter(
        chunk_size=CHUNK_SIZE,
        chunk_overlap=CHUNK_OVERLAP,
        encoding_name="cl100k_base",
    )
    chunks = splitter.split_documents(docs)
    log.info(f"[INGEST] Split into {len(chunks)} chunks")

    texts = [c.page_content for c in chunks]

    # Get OpenAI embeddings
    vectors = embed_texts(texts)

    # Build payloads with source as the original filename
    payloads = []
    for idx, text in enumerate(texts):
        payloads.append(
            {
                "source": source_name,
                "chunk_index": idx,
                "text": text,
            }
        )

    # Store in Qdrant
    insert_vectors(vectors, payloads)
    log.info(f"[INGEST] Successfully ingested {source_name} into Qdrant")


def ingest_all():
    pdfs = list(DOCUMENTS_DIR.glob("*.pdf"))
    log.info(f"[INGEST] Found {len(pdfs)} document(s) in {DOCUMENTS_DIR}")

    if not pdfs:
        log.info("[INGEST] No PDF files found")
        return

    for pdf in pdfs:
        ingest_pdf(pdf)


if __name__ == "__main__":
    ingest_all()
