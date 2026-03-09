# ai/src/agents/bank_chat/utils/embeddings.py
import os

from dotenv import load_dotenv

from langchain_core.embeddings import Embeddings
from langchain_openai import OpenAIEmbeddings
from langchain_voyageai import VoyageAIEmbeddings


load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_BANK_CHAT")
VOYAGE_API_KEY = os.getenv("VOYAGE_API_KEY")


def get_embedding_model() -> Embeddings:
    """
    Returns a provider-agnostic Embeddings interface.
    Switch provider via EMBEDDING_PROVIDER env var: "voyageai" (default) or "openai".
    """
    provider = os.getenv("EMBEDDING_PROVIDER", "voyageai").lower()

    if provider == "voyageai":
        return VoyageAIEmbeddings(
            voyage_api_key=VOYAGE_API_KEY,
            model="voyage-4-lite",
        )
    elif provider == "openai":
        return OpenAIEmbeddings(
            model="text-embedding-3-small",
            api_key=OPENAI_API_KEY,
        )
    else:
        raise ValueError(f"Unsupported EMBEDDING_PROVIDER: '{provider}'. Use 'voyageai' or 'openai'.")
