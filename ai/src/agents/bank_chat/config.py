#ai\src\agents\bank_chat\config.py
import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

# OpenAI Configuration
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_BANK_CHAT")
MODEL = "gpt-4.1-mini"
EMBEDDING_MODEL = os.getenv("BANK_CHAT_EMBEDDING_MODEL", "text-embedding-3-large")

# Microsoft Graph Config
MICROSOFT_TENANT_ID = os.getenv("MICROSOFT_TENANT_ID")
MICROSOFT_CLIENT_ID = os.getenv("MICROSOFT_CLIENT_ID")
MICROSOFT_CLIENT_SECRET = os.getenv("MICROSOFT_CLIENT_SECRET")
SENDER_EMAIL = os.getenv("SENDER_EMAIL")

# RAG (Qdrant) Configuration
PROJECT_ROOT = Path(__file__).resolve().parents[3]

DATA_DIR = PROJECT_ROOT / "data"
DOCUMENTS_DIR = DATA_DIR / "bank_docs"

DOCUMENTS_DIR.mkdir(parents=True, exist_ok=True)

CHUNK_SIZE = 800
CHUNK_OVERLAP = 200

# Qdrant collection for bank documents
RAG_COLLECTION_NAME = os.getenv("QDRANT_COLLECTION", "bank_docs")


# MinIO Configuration for RAG Documents
MINIO_BANK_DOCS_PREFIX = "bank_docs/"  # Prefix for organizing PDFs in MinIO

# MinIO Configuration for Conversation Files (DOCX uploads)
MINIO_BANK_CHAT_FILES_PREFIX = "bank_chat_files/"  # Prefix for conversation files

# Temporary directory for processing PDFs downloaded from MinIO
TEMP_DIR = PROJECT_ROOT / "temp"
TEMP_DIR.mkdir(parents=True, exist_ok=True)
