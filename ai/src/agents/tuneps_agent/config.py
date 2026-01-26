# ai/src/agents/tuneps_agent/config.py
import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

# =============================================================================
# OpenAI Configuration
# =============================================================================
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_TUNEPS", os.getenv("OPENAI_API_KEY"))
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "text-embedding-3-small")
LLM_MODEL = os.getenv("TUNEPS_LLM_MODEL", "gpt-4.1")

# =============================================================================
# Qdrant Configuration
# =============================================================================
QDRANT_URL = os.getenv("QDRANT_URL")
QDRANT_API_KEY = os.getenv("QDRANT_API_KEY")
QDRANT_COLLECTION = os.getenv("QDRANT_TUNEPS_COLLECTION", "tuneps_tenders")
EMBEDDING_DIM = int(os.getenv("EMBEDDING_DIM", "1536"))

# =============================================================================
# Scraper Configuration
# =============================================================================
TUNEPS_BASE_URL = "https://www.tuneps.tn"
SCRAPE_DELAY_SECONDS = float(os.getenv("TUNEPS_SCRAPE_DELAY", "0.5"))
MAX_PAGES_PER_SCRAPE = int(os.getenv("TUNEPS_MAX_PAGES", "50"))
HEADLESS_BROWSER = os.getenv("TUNEPS_HEADLESS", "true").lower() == "true"

# =============================================================================
# RAG Configuration
# =============================================================================
CHUNK_SIZE = 800
CHUNK_OVERLAP = 200
EMBEDDING_BATCH_SIZE = 32
RAG_SEARCH_LIMIT = 5

# =============================================================================
# Database Configuration
# =============================================================================
CHAT_HISTORY_TABLE = "tuneps_history"

# =============================================================================
# File Paths
# =============================================================================
PROJECT_ROOT = Path(__file__).resolve().parents[4]
TEMP_DIR = PROJECT_ROOT / "temp" / "tuneps"
TEMP_DIR.mkdir(parents=True, exist_ok=True)
