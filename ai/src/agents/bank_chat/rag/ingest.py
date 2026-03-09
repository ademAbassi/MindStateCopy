# src/agents/bank_chat/rag/ingest.py
from pathlib import Path

from langchain_community.document_loaders import PyPDFLoader
from langchain_text_splitters import TokenTextSplitter

from ..utils.logger import log
from ..utils.embeddings import get_embedding_model

from ai.src.clients.vector.qdrant_storage import insert_vectors


CHUNK_SIZE = 800
CHUNK_OVERLAP = 200
EMBEDDING_BATCH_SIZE = 32

# Get the provider-agnostic embedding model
embeddings = get_embedding_model()


def ingest_pdf(file_path: Path, filename: str = None):
    """
    Ingest a PDF from file path (temporary file downloaded from MinIO).
    
    Args:
        file_path: Path to PDF file (can be temporary file)
        filename: Original filename to use as source in Qdrant (if None, uses file_path.name)
    """
    # Use provided filename or extract from path
    source_name = filename if filename else file_path.name
    
    log.info(f"[INGEST_RAG_DOCS] Loading {source_name}...")

    loader = PyPDFLoader(str(file_path))
    docs = loader.load()

    splitter = TokenTextSplitter(
        chunk_size=CHUNK_SIZE,
        chunk_overlap=CHUNK_OVERLAP,
        encoding_name="cl100k_base",
    )
    chunks = splitter.split_documents(docs)
    log.info(f"[INGEST_RAG_DOCS] Split into {len(chunks)} chunks")

    texts = [c.page_content for c in chunks]

    # Get embeddings using the LangChain abstracted model
    # (embed_documents automatically handles batching beneath the interface)
    vectors = embeddings.embed_documents(texts)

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
    log.info(f"[INGEST_RAG_DOCS] Successfully ingested {source_name} into Qdrant")
