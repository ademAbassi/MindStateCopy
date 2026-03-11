#ai\src\agents\bank_chat\config.py
import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

# RAG (Qdrant) Configuration
PROJECT_ROOT = Path(__file__).resolve().parents[3]

# Qdrant collection for bank documents
RAG_COLLECTION_NAME = os.getenv("QDRANT_COLLECTION", "bank_docs")

# MinIO Configuration for RAG Documents
MINIO_BANK_DOCS_PREFIX = "bank_docs/"  # Prefix for organizing PDFs in MinIO

# MinIO Configuration for Conversation Files (DOCX uploads)
MINIO_BANK_CHAT_FILES_PREFIX = "bank_chat_files/"  # Prefix for conversation files

# Temporary directory for processing PDFs downloaded from MinIO
TEMP_DIR = PROJECT_ROOT / "temp"
TEMP_DIR.mkdir(parents=True, exist_ok=True)

# Embedding dimension for the bank_chat agent (Voyage AI voyage-4-lite = 1024)
BANK_CHAT_EMBEDDING_DIM = 1024
