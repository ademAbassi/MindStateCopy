# ai/src/agents/bank_chat/utils/embeddings.py
import os

from dotenv import load_dotenv

import voyageai
from langchain_core.embeddings import Embeddings
from langchain_openai import OpenAIEmbeddings


load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_BANK_CHAT")
VOYAGE_API_KEY = os.getenv("VOYAGE_AI_API_KEY_BANK_AGENT")


class CustomVoyageAIEmbeddings(Embeddings):
    """Custom wrapper to bypass langchain-voyageai version conflicts."""
    def __init__(self, api_key: str, model: str):
        self.client = voyageai.Client(api_key=api_key)
        self.model = model

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        # Voyage AI handles batching automatically up to 72 texts / 320k tokens per call
        # We can implement explicit batching here if needed later.
        response = self.client.embed(texts, model=self.model, input_type="document")
        return response.embeddings

    def embed_query(self, text: str) -> list[float]:
        response = self.client.embed([text], model=self.model, input_type="query")
        return response.embeddings[0]


def get_embedding_model() -> Embeddings:
    """
    Returns a provider-agnostic Embeddings interface.
    Switch provider via EMBEDDING_PROVIDER env var: "voyageai" (default) or "openai".
    """
    provider = os.getenv("EMBEDDING_PROVIDER", "voyageai").lower()

    if provider == "voyageai":
        return CustomVoyageAIEmbeddings(
            api_key=VOYAGE_API_KEY,
            model="voyage-4-lite",
        )
    elif provider == "openai":
        return OpenAIEmbeddings(
            model="text-embedding-3-small",
            api_key=OPENAI_API_KEY,
        )
    else:
        raise ValueError(f"Unsupported EMBEDDING_PROVIDER: '{provider}'. Use 'voyageai' or 'openai'.")
