# ai/src/agents/finance_agent2/config.py
import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

# OpenAI Configuration
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
BASE_URL = os.getenv("BASE_URL", "http://localhost:8000")

# Microsoft Graph Config (for email capabilities)
MICROSOFT_TENANT_ID = os.getenv("MICROSOFT_TENANT_ID")
MICROSOFT_CLIENT_ID = os.getenv("MICROSOFT_CLIENT_ID")
MICROSOFT_CLIENT_SECRET = os.getenv("MICROSOFT_CLIENT_SECRET")
SENDER_EMAIL = os.getenv("SENDER_EMAIL")

# RAG (Qdrant) Configuration
PROJECT_ROOT = Path(__file__).resolve().parents[3]

# Qdrant collection for finance documents
RAG_COLLECTION_NAME = os.getenv("QDRANT_FINANCE_COLLECTION", "finance_docs")

# MinIO Configuration for RAG Documents
MINIO_FINANCE_DOCS_PREFIX = "finance_docs/"  # Prefix for organizing PDFs in MinIO

# MinIO Configuration for Conversation Files (Excel/CSV uploads)
MINIO_FINANCE_FILES_PREFIX = "finance_files/"  # Prefix for conversation files

# Temporary directory for processing files downloaded from MinIO
TEMP_DIR = PROJECT_ROOT / "temp"
TEMP_DIR.mkdir(parents=True, exist_ok=True)

# ============================================================================
# File Upload Validation Configuration
# ============================================================================

# Maximum file size (25 MB - optimal for performance and memory)
MAX_FILE_SIZE = 25 * 1024 * 1024  # 25 MB

# Maximum number of rows (prevents memory exhaustion)
MAX_ROWS = 1_500_000  # 500K rows

# Allowed file extensions
ALLOWED_EXTENSIONS = ['.csv', '.xlsx', '.xls']

# Warning threshold for large files (suggest sampling above this)
WARNING_THRESHOLD = 100_000  # 100K rows

# File size categories for user feedback
FILE_SIZE_SMALL = 10 * 1024 * 1024   # 10 MB
FILE_SIZE_MEDIUM = 25 * 1024 * 1024  # 25 MB
