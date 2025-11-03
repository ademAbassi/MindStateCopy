import os
import openai

openai.api_key = os.getenv("OPENAI_API_KEY")
EMBED_MODEL = os.getenv("EMBEDDING_MODEL", "text-embedding-3-small")

def embed_text(text: str) -> list:
    # Adapt call based on openai lib version
    resp = openai.embeddings.create(input=text, model=EMBED_MODEL)
    return resp["data"][0]["embedding"]
