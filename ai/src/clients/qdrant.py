import os, logging, uuid
from qdrant_client import QdrantClient
from qdrant_client.http import models as rest

from dotenv import load_dotenv
load_dotenv()

QDRANT_URL = os.getenv("QDRANT_URL")
COLLECTION = os.getenv("COLLECTION_NAME")
EMBED_DIM = int(os.getenv("EMBEDDING_DIM"))

client = QdrantClient(url=QDRANT_URL)

def ensure_collection():
    try:
        existing = [c.name for c in client.get_collections().collections]
        if COLLECTION not in existing:
            client.recreate_collection(
                collection_name=COLLECTION,
                vectors_config=rest.VectorParams(size=EMBED_DIM, distance=rest.Distance.COSINE),
            )
            logging.info("Created collection %s", COLLECTION)
    except Exception as e:
        logging.error("Qdrant ensure_collection failed: %s", e)
###########
def upsert_text(client_id: str, text: str, embedding: list, metadata: dict = None):
    ensure_collection()
    payload = metadata or {}
    payload["client_id"] = client_id
    payload["text"] = text
    point_id = str(uuid.uuid4())
    client.upsert(
        collection_name=COLLECTION,
        points=[rest.PointStruct(id=point_id, vector=embedding, payload=payload)]
    )
    return point_id

def query_similar(client_id: str, embedding: list, limit: int = 4):
    ensure_collection()
    try:
        res = client.search(
            collection_name=COLLECTION,
            query_vector=embedding,
            limit=limit,
            with_payload=True,
            query_filter=rest.Filter(
                must=[rest.FieldCondition(key="client_id", match=rest.MatchValue(value=client_id))]
            )
        )
        return res
    except Exception as e:
        logging.error("Qdrant search error: %s", e)
        return []
