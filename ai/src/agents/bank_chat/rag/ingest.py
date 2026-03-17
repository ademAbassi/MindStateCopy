# src/agents/bank_chat/rag/ingest.py
import os
import voyageai
from dotenv import load_dotenv
from pathlib import Path

from langchain_community.document_loaders import PyPDFLoader
from langchain_text_splitters import TokenTextSplitter, RecursiveCharacterTextSplitter

from ..config import BANK_CHAT_EMBEDDING_DIM
from ..utils.logger import log
from ..utils.embeddings import get_embedding_model

from ai.src.clients.vector.qdrant_storage import insert_vectors


CHUNK_SIZE = 800
CHUNK_OVERLAP = 200

# Get the provider-agnostic embedding model
embeddings = get_embedding_model()


def _get_splitter():
    """
    Returns the appropriate text splitter based on the embedding provider.
    - voyageai: RecursiveCharacterTextSplitter with Voyage AI token counting
    - openai: TokenTextSplitter with cl100k_base encoding
    """
    load_dotenv()
    provider = os.getenv("EMBEDDING_PROVIDER").lower()

    if provider == "voyageai":
        vo = voyageai.Client(api_key=os.getenv("VOYAGE_AI_API_KEY_BANK_AGENT"))
        return RecursiveCharacterTextSplitter(
            chunk_size=CHUNK_SIZE,
            chunk_overlap=CHUNK_OVERLAP,
            length_function=lambda text: vo.count_tokens([text], model="voyage-4-lite"),
        )
    else:
        return TokenTextSplitter(
            chunk_size=CHUNK_SIZE,
            chunk_overlap=CHUNK_OVERLAP,
            encoding_name="cl100k_base",
        )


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

    splitter = _get_splitter()
    chunks = splitter.split_documents(docs)
    log.info(f"[INGEST_RAG_DOCS] Split into {len(chunks)} chunks")

    texts = [c.page_content for c in chunks]

    # Guard: skip embedding if no text was extracted
    if not texts:
        log.warning(f"[INGEST_RAG_DOCS] No text extracted from {source_name} — PDF may be image-based (scanned)")
        raise ValueError(f"No text could be extracted from '{source_name}'. The PDF may be image-based or empty.")

    # Get embeddings using the LangChain abstracted model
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

    # Store in Qdrant (pass local dimension for collection creation)
    insert_vectors(vectors, payloads, dimension=BANK_CHAT_EMBEDDING_DIM)
    log.info(f"[INGEST_RAG_DOCS] Successfully ingested {source_name} into Qdrant")
