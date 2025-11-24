# src/clients/vector/qdrant_storage.py

import os
import logging
import uuid
from typing import List, Dict, Any

from qdrant_client import QdrantClient
from qdrant_client.http import models as rest

from dotenv import load_dotenv

load_dotenv()

QDRANT_URL = os.getenv("QDRANT_URL")
QDRANT_API_KEY = os.getenv("QDRANT_API_KEY")  # Optional, for cloud instances
QDRANT_COLLECTION = os.getenv("QDRANT_COLLECTION")
EMBED_DIM = int(os.getenv("EMBEDDING_DIM"))

client = QdrantClient(
    url=QDRANT_URL,
    api_key=QDRANT_API_KEY,
)


def ensure_collection():
    """Create the collection if it doesn't exist."""
    try:
        collections = client.get_collections().collections
        existing = [c.name for c in collections]

        if QDRANT_COLLECTION not in existing:
            client.recreate_collection(
                collection_name=QDRANT_COLLECTION,
                vectors_config=rest.VectorParams(
                    size=EMBED_DIM,
                    distance=rest.Distance.COSINE,
                ),
            )
            logging.info("Created collection %s", QDRANT_COLLECTION)
    except Exception as e:
        logging.error("Qdrant ensure_collection failed: %s", e)


# --- Insert vectors ---
def insert_vectors(vectors: List[List[float]], payloads: List[Dict[str, Any]]):
    """
    Insert a batch of vectors and their metadata (payloads) into Qdrant.
    Each point is assigned a UUID string as its ID.
    """
    ensure_collection()

    if len(vectors) != len(payloads):
        raise ValueError(
            f"vectors len ({len(vectors)}) != payloads len ({len(payloads)})"
        )

    points: List[rest.PointStruct] = []

    for i, v in enumerate(vectors):
        payload = payloads[i]
        point_id = str(uuid.uuid4())  # valid UUID ID

        points.append(
            rest.PointStruct(
                id=point_id,
                vector=v,
                payload=payload,
            )
        )

    client.upsert(
        collection_name=QDRANT_COLLECTION,
        points=points,
    )


# --- Search similar vectors ---
def search_vector(vector: List[float], limit: int = 5) -> List[Dict[str, Any]]:
    """
    Search for the most similar vectors in Qdrant.
    Returns list of dicts with keys: id, score, payload
    """
    ensure_collection()

    results = client.search(
        collection_name=QDRANT_COLLECTION,
        query_vector=vector,
        limit=limit,
        with_payload=True,
    )

    output: List[Dict[str, Any]] = []
    for r in results:
        output.append(
            {
                "id": r.id,
                "score": r.score,
                "payload": r.payload,
            }
        )

    return output


# --- Delete all data (optional utility) ---
def clear_collection(collection: str):
    """
    Remove all points in the collection.
    """
    client.delete(
        collection_name=collection,
        points_selector=rest.FilterSelector(
            filter=rest.Filter(must=[])
        ),
    )
    print(f"🧹 Cleared collection: {collection}")


def upsert_text(client_id: str, text: str, embedding: list, metadata: dict = None):
    """
    Insert a single text with its embedding.
    """
    ensure_collection()

    payload = metadata or {}
    payload["client_id"] = client_id
    payload["text"] = text

    point_id = str(uuid.uuid4())

    client.upsert(
        collection_name=QDRANT_COLLECTION,
        points=[
            rest.PointStruct(
                id=point_id,
                vector=embedding,
                payload=payload,
            )
        ],
    )

    return point_id


def query_similar(client_id: str, embedding: list, limit: int = 4):
    """
    Query similar vectors filtered by client_id field in payload.
    """
    ensure_collection()

    try:
        res = client.search(
            collection_name=QDRANT_COLLECTION,
            query_vector=embedding,
            limit=limit,
            with_payload=True,
            query_filter=rest.Filter(
                must=[
                    rest.FieldCondition(
                        key="client_id",
                        match=rest.MatchValue(value=client_id),
                    )
                ]
            ),
        )
        return res
    except Exception as e:
        logging.error("Qdrant search error: %s", e)
        return []
