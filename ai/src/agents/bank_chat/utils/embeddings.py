# ai/src/agents/bank_chat/utils/embeddings.py
import os

from dotenv import load_dotenv

from langchain_core.embeddings import Embeddings
from langchain_openai import OpenAIEmbeddings


load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_BANK_CHAT")


def get_embedding_model() -> Embeddings:
    """
    Returns a provider-agnostic Embeddings interface from LangChain.
    Currently configured to use OpenAI via langchain-openai.
    """
    model_name = "text-embedding-3-small"
    
    return OpenAIEmbeddings(
        model=model_name,
        api_key=OPENAI_API_KEY
    )
