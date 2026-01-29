# ai/src/agents/tuneps_agent/services/qdrant_service.py
"""
Qdrant vector storage service for TUNEPS tenders.
Provides methods to index and search tender data.
"""
import os
import uuid
import logging
from typing import List, Dict, Any, Optional

from qdrant_client import QdrantClient
from qdrant_client.http import models as rest
from openai import OpenAI
from dotenv import load_dotenv

from ..config import (
    QDRANT_URL,
    QDRANT_API_KEY,
    QDRANT_COLLECTION,
    EMBEDDING_DIM,
    OPENAI_API_KEY,
    EMBEDDING_MODEL,
    EMBEDDING_BATCH_SIZE,
)
from ..utils.logger import log

load_dotenv()

# Initialize clients
qdrant_client = QdrantClient(url=QDRANT_URL, api_key=QDRANT_API_KEY)
openai_client = OpenAI(api_key=OPENAI_API_KEY)


class TunepsQdrantService:
    """Service for managing TUNEPS tender vectors in Qdrant."""
    
    @staticmethod
    def ensure_collection():
        """Create the TUNEPS collection if it doesn't exist."""
        try:
            collections = qdrant_client.get_collections().collections
            existing = [c.name for c in collections]

            if QDRANT_COLLECTION not in existing:
                qdrant_client.recreate_collection(
                    collection_name=QDRANT_COLLECTION,
                    vectors_config=rest.VectorParams(
                        size=EMBEDDING_DIM,
                        distance=rest.Distance.COSINE,
                    ),
                )
                log.info(f"Created Qdrant collection: {QDRANT_COLLECTION}")
            else:
                log.info(f"Qdrant collection {QDRANT_COLLECTION} already exists")
        except Exception as e:
            log.error(f"Qdrant ensure_collection failed: {e}")
            raise

    @staticmethod
    def embed_texts(texts: List[str]) -> List[List[float]]:
        """
        Embed a batch of texts using OpenAI embeddings.
        Returns a list of embedding vectors.
        """
        vectors: List[List[float]] = []

        for i in range(0, len(texts), EMBEDDING_BATCH_SIZE):
            batch = texts[i:i + EMBEDDING_BATCH_SIZE]
            
            response = openai_client.embeddings.create(
                model=EMBEDDING_MODEL,
                input=batch,
            )

            for item in response.data:
                vectors.append(item.embedding)

        return vectors

    @staticmethod
    def embed_query(query: str) -> List[float]:
        """Embed a single query string."""
        response = openai_client.embeddings.create(
            model=EMBEDDING_MODEL,
            input=query,
        )
        return response.data[0].embedding

    @staticmethod
    def insert_tender_vectors(
        tender_reference: str,
        chunks: List[str],
        metadata: Dict[str, Any]
    ) -> int:
        """
        Insert tender chunks into Qdrant with metadata.
        
        Args:
            tender_reference: Unique tender reference
            chunks: List of text chunks to embed
            metadata: Common metadata for all chunks (title, organization, etc.)
            
        Returns:
            Number of vectors inserted
        """
        TunepsQdrantService.ensure_collection()
        
        if not chunks:
            return 0

        # Generate embeddings
        vectors = TunepsQdrantService.embed_texts(chunks)

        # Build points with metadata
        points: List[rest.PointStruct] = []
        
        for idx, (vector, chunk) in enumerate(zip(vectors, chunks)):
            payload = {
                "tender_reference": tender_reference,
                "chunk_index": idx,
                "text": chunk,
                **metadata  # Include title, organization, category, etc.
            }
            
            points.append(
                rest.PointStruct(
                    id=str(uuid.uuid4()),
                    vector=vector,
                    payload=payload,
                )
            )

        # Upsert to Qdrant
        qdrant_client.upsert(
            collection_name=QDRANT_COLLECTION,
            points=points,
        )
        
        log.info(f"Inserted {len(points)} vectors for tender {tender_reference}")
        return len(points)

    @staticmethod
    def search(
        query: str,
        limit: int = 5,
        category: Optional[str] = None,
        organization: Optional[str] = None,
        region: Optional[str] = None,
        possibilite_groupement: Optional[bool] = None,
        marche_cadre: Optional[bool] = None,
        max_cautionnement: Optional[float] = None,
        min_lots: Optional[int] = None,
        min_score: float = 0.5
    ) -> List[Dict[str, Any]]:
        """
        Search for relevant tender chunks.
        
        Args:
            query: Search query
            limit: Maximum number of results
            category: Optional category filter
            organization: Optional organization filter
            region: Optional region filter
            possibilite_groupement: Filter by groupement possibility
            marche_cadre: Filter by marche cadre
            max_cautionnement: Maximum cautionnement amount
            min_lots: Minimum number of lots
            min_score: Minimum similarity score
            
        Returns:
            List of matching results with scores and payloads
        """
        TunepsQdrantService.ensure_collection()
        
        # Build query filter if needed
        must_conditions = []
        
        # NOTE: Category filter disabled because categories in DB are in French
        # while tool descriptions use English names. Semantic search handles this better.
        # if category:
        #     must_conditions.append(
        #         rest.FieldCondition(
        #             key="category",
        #             match=rest.MatchValue(value=category),
        #         )
        #     )
        
        if organization:
            must_conditions.append(
                rest.FieldCondition(
                    key="organization",
                    match=rest.MatchText(text=organization),
                )
            )
        
        if region:
            must_conditions.append(
                rest.FieldCondition(
                    key="region",
                    match=rest.MatchText(text=region),  # Case-insensitive text match
                )
            )
        
        # Boolean filters
        if possibilite_groupement is not None:
            must_conditions.append(
                rest.FieldCondition(
                    key="possibilite_groupement",
                    match=rest.MatchValue(value=possibilite_groupement),
                )
            )
        
        if marche_cadre is not None:
            must_conditions.append(
                rest.FieldCondition(
                    key="marche_cadre",
                    match=rest.MatchValue(value=marche_cadre),
                )
            )
        
        # Range filters
        if max_cautionnement is not None:
            must_conditions.append(
                rest.FieldCondition(
                    key="total_cautionnement",
                    range=rest.Range(
                        lte=max_cautionnement
                    )
                )
            )
        
        if min_lots is not None:
            must_conditions.append(
                rest.FieldCondition(
                    key="nombre_lots",
                    range=rest.Range(
                        gte=min_lots
                    )
                )
            )
        
        query_filter = rest.Filter(must=must_conditions) if must_conditions else None
        
        # Embed query
        query_vector = TunepsQdrantService.embed_query(query)
        
        # Search
        results = qdrant_client.query_points(
            collection_name=QDRANT_COLLECTION,
            query=query_vector,
            limit=limit,
            with_payload=True,
            with_vectors=False,
            query_filter=query_filter,
        )

        output: List[Dict[str, Any]] = []
        for r in results.points:
            if r.score >= min_score:
                output.append({
                    "id": r.id,
                    "score": r.score,
                    "payload": r.payload,
                })
        
        log.info(f"Search found {len(output)} results for: {query[:50]}...")
        return output

    @staticmethod
    def delete_tender_vectors(tender_reference: str) -> bool:
        """Delete all vectors for a specific tender."""
        TunepsQdrantService.ensure_collection()
        
        try:
            qdrant_client.delete(
                collection_name=QDRANT_COLLECTION,
                points_selector=rest.FilterSelector(
                    filter=rest.Filter(
                        must=[
                            rest.FieldCondition(
                                key="tender_reference",
                                match=rest.MatchValue(value=tender_reference)
                            )
                        ]
                    )
                ),
            )
            log.info(f"Deleted vectors for tender: {tender_reference}")
            return True
        except Exception as e:
            log.error(f"Error deleting vectors for tender {tender_reference}: {e}")
            return False

    @staticmethod
    def get_collection_stats() -> Dict[str, Any]:
        """Get statistics about the TUNEPS collection."""
        try:
            info = qdrant_client.get_collection(QDRANT_COLLECTION)
            return {
                "collection_name": QDRANT_COLLECTION,
                "points_count": info.points_count,
                "status": info.status,
            }
        except Exception as e:
            log.error(f"Error getting collection stats: {e}")
            return {"error": str(e)}

    @staticmethod
    def list_indexed_tenders() -> List[str]:
        """Get list of unique tender references in the collection."""
        TunepsQdrantService.ensure_collection()
        
        try:
            response = qdrant_client.scroll(
                collection_name=QDRANT_COLLECTION,
                limit=2000,
                with_payload=["tender_reference"],
                with_vectors=False,
            )

            references = set()
            for point in response[0]:
                if "tender_reference" in point.payload:
                    references.add(point.payload["tender_reference"])

            return list(references)
        except Exception as e:
            log.error(f"Error listing indexed tenders: {e}")
            return []
