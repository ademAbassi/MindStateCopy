# src/clients/vector/qdrant_storage.py

import os
import logging
import uuid
from typing import List, Dict, Any, Optional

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
    #api_key=QDRANT_API_KEY,
)


def ensure_collection(dimension: Optional[int] = None):
    """Create the collection if it doesn't exist."""
    dim = dimension or EMBED_DIM
    try:
        collections = client.get_collections().collections
        existing = [c.name for c in collections]

        if QDRANT_COLLECTION not in existing:
            client.recreate_collection(
                collection_name=QDRANT_COLLECTION,
                vectors_config=rest.VectorParams(
                    size=dim,
                    distance=rest.Distance.COSINE,
                ),
            )
            logging.info("Created collection %s", QDRANT_COLLECTION)
    except Exception as e:
        logging.error("Qdrant ensure_collection failed: %s", e)


def get_collection_dim() -> int | None:
    """Returns the current collection's vector dimension, or None if it doesn't exist."""
    try:
        info = client.get_collection(QDRANT_COLLECTION)
        return info.config.params.vectors.size
    except Exception:
        return None


def delete_qdrant_collection():
    """Delete the entire collection (all vectors + schema)."""
    try:
        client.delete_collection(QDRANT_COLLECTION)
        logging.info("Deleted Qdrant collection: %s", QDRANT_COLLECTION)
    except Exception as e:
        logging.error("Failed to delete collection %s: %s", QDRANT_COLLECTION, e)
        raise


# --- Insert vectors ---
def insert_vectors(vectors: List[List[float]], payloads: List[Dict[str, Any]], dimension: Optional[int] = None):
    """
    Insert a batch of vectors and their metadata (payloads) into Qdrant.
    Each point is assigned a UUID string as its ID.
    """
    ensure_collection(dimension=dimension)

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
def search_vector(vector: List[float], limit: int = 5, dimension: Optional[int] = None) -> List[Dict[str, Any]]:
    """
    Search for the most similar vectors in Qdrant.
    Returns list of dicts with keys: id, score, payload
    """
    ensure_collection(dimension=dimension)

    results = client.query_points(
        collection_name=QDRANT_COLLECTION,
        query=vector,                 # query vector
        limit=limit,
        with_payload=True,
        with_vectors=False,
    )

    output: List[Dict[str, Any]] = []
    for r in results.points:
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
        res = client.query_points(
            collection_name=QDRANT_COLLECTION,
            query=embedding,
            limit=limit,
            with_payload=True,
            with_vectors=False,
            query_filter=rest.Filter(
                must=[
                    rest.FieldCondition(
                        key="client_id",
                        match=rest.MatchValue(value=client_id),
                    )
                ]
            ),
        )
        return res.points
    except Exception as e:
        logging.error("Qdrant search error: %s", e)
        return []


# --- Delete vectors for a specific PDF source ---
def delete_vectors_by_source(source_name: str) -> int:
    """
    Delete all vectors whose payload.source == source_name.
    Returns the number of deleted points.
    """
    ensure_collection()

    try:
        result = client.delete(
            collection_name=QDRANT_COLLECTION,
            points_selector=rest.FilterSelector(
                filter=rest.Filter(
                    must=[
                        rest.FieldCondition(
                            key="source",
                            match=rest.MatchValue(value=source_name)
                        )
                    ]
                )
            ),
        )

        if hasattr(result, "result"):
            return result.result
        
        return 0

    except Exception as e:
        logging.error(f"Error deleting vectors for source={source_name}: {e}")
        return 0


# --- List stored document sources ---
def list_document_sources() -> list:
    """
    Returns a list of unique payload.source values stored in the collection.
    """
    ensure_collection()

    try:
        response = client.scroll(
            collection_name=QDRANT_COLLECTION,
            limit=2000,
            with_payload=True,
            with_vectors=False,
        )

        sources = set()
        for point in response[0]:
            if "source" in point.payload:
                sources.add(point.payload["source"])

        return list(sources)

    except Exception as e:
        logging.error("Error listing document sources: %s", e)
        return []

