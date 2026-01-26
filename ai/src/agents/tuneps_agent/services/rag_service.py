# ai/src/agents/tuneps_agent/services/rag_service.py
"""
RAG Service for indexing and retrieving TUNEPS tender data.
Combines text splitting with Qdrant vector storage.
"""
from typing import List, Dict, Any, Optional
from langchain_text_splitters import RecursiveCharacterTextSplitter
from sqlalchemy.orm import Session

from ..config import CHUNK_SIZE, CHUNK_OVERLAP, RAG_SEARCH_LIMIT
from ..db.models import Tender
from .qdrant_service import TunepsQdrantService
from ..utils.logger import log


class TunepsRAGService:
    """
    RAG service for TUNEPS tenders.
    
    Handles:
    - Chunking tender content for embedding
    - Indexing tenders into Qdrant
    - Semantic search over tender data
    """
    
    def __init__(self):
        self.text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=CHUNK_SIZE,
            chunk_overlap=CHUNK_OVERLAP,
            length_function=len,
            separators=["\n\n", "\n", ". ", " ", ""]
        )
        self.qdrant = TunepsQdrantService()
    
    def prepare_tender_content(self, tender: Tender) -> str:
        """
        Prepare tender content for chunking and embedding.
        Combines all relevant fields into a searchable text.
        """
        sections = []
        
        # Title and reference
        sections.append(f"Référence: {tender.reference}")
        sections.append(f"Titre: {tender.title}")
        
        # Organization
        if tender.organization:
            sections.append(f"Acheteur: {tender.organization}")
        
        # Classification
        if tender.category:
            sections.append(f"Catégorie: {tender.category}")
        if tender.subcategory:
            sections.append(f"Sous-catégorie: {tender.subcategory}")
        
        # Dates
        if tender.publication_date:
            sections.append(f"Date de publication: {tender.publication_date.strftime('%d/%m/%Y')}")
        if tender.deadline:
            sections.append(f"Date limite: {tender.deadline.strftime('%d/%m/%Y')}")
        if tender.opening_date:
            sections.append(f"Date d'ouverture: {tender.opening_date.strftime('%d/%m/%Y')}")
        
        # Currency
        if tender.currency:
            sections.append(f"Devise: {tender.currency}")
        
        # Location
        if tender.region:
            sections.append(f"Région: {tender.region}")
        
        # Content
        if tender.documents_required:
            sections.append(f"\nDocuments requis:\n{tender.documents_required}")
        
        # Raw content (if available and not redundant)
        if tender.raw_content and len(tender.raw_content) > len("\n".join(sections)):
            sections.append(f"\nContenu complet:\n{tender.raw_content}")
        
        return "\n".join(sections)
    
    def chunk_content(self, content: str) -> List[str]:
        """Split content into chunks for embedding."""
        chunks = self.text_splitter.split_text(content)
        return chunks
    
    def index_tender(self, tender: Tender) -> int:
        """
        Index a single tender into Qdrant.
        
        Args:
            tender: Tender model instance
            
        Returns:
            Number of chunks indexed
        """
        log.info(f"Indexing tender: {tender.reference}")
        
        # Prepare content
        content = self.prepare_tender_content(tender)
        
        # Chunk content
        chunks = self.chunk_content(content)
        
        if not chunks:
            log.warning(f"No chunks generated for tender {tender.reference}")
            return 0
        
        # Build metadata
        metadata = {
            "title": tender.title or "",
            "organization": tender.organization or "",
            "category": tender.category or "",
            "deadline": tender.deadline.isoformat() if tender.deadline else "",
            "publication_date": tender.publication_date.isoformat() if tender.publication_date else "",
            "currency": tender.currency or "TND",
            "region": tender.region or "",
            "url": tender.url or "",
            "status": tender.status or "active",
        }
        
        # Insert into Qdrant
        count = TunepsQdrantService.insert_tender_vectors(
            tender_reference=tender.reference,
            chunks=chunks,
            metadata=metadata
        )
        
        log.info(f"Indexed {count} chunks for tender {tender.reference}")
        return count
    
    def index_all_tenders(self, db: Session, force_reindex: bool = False) -> Dict[str, int]:
        """
        Index all tenders from the database.
        
        Args:
            db: Database session
            force_reindex: If True, reindex even already indexed tenders
            
        Returns:
            Statistics dict with counts
        """
        stats = {
            "total": 0,
            "indexed": 0,
            "skipped": 0,
            "errors": 0,
        }
        
        # Get tenders to index
        query = db.query(Tender)
        if not force_reindex:
            query = query.filter(Tender.indexed == False)
        
        tenders = query.all()
        stats["total"] = len(tenders)
        
        log.info(f"Starting indexing of {stats['total']} tenders")
        
        for tender in tenders:
            try:
                # Delete existing vectors if reindexing
                if force_reindex:
                    TunepsQdrantService.delete_tender_vectors(tender.reference)
                
                # Index tender
                chunks_count = self.index_tender(tender)
                
                if chunks_count > 0:
                    # Mark as indexed
                    tender.indexed = True
                    db.commit()
                    stats["indexed"] += 1
                else:
                    stats["skipped"] += 1
                    
            except Exception as e:
                log.error(f"Error indexing tender {tender.reference}: {e}")
                stats["errors"] += 1
                db.rollback()
        
        log.info(f"Indexing completed: {stats}")
        return stats
    
    @staticmethod
    def search(
        query: str,
        limit: int = None,
        category: str = None,
        organization: str = None
    ) -> List[Dict[str, Any]]:
        """
        Search for relevant tender chunks.
        
        Args:
            query: Search query in natural language
            limit: Maximum results
            category: Optional category filter
            organization: Optional organization filter
            
        Returns:
            List of matching results with metadata
        """
        limit = limit or RAG_SEARCH_LIMIT
        
        results = TunepsQdrantService.search(
            query=query,
            limit=limit,
            category=category,
            organization=organization,
        )
        
        return results
    
    @staticmethod
    def search_formatted(
        query: str,
        limit: int = None,
        category: str = None
    ) -> str:
        """
        Search and return formatted string for LLM context.
        
        Args:
            query: Search query
            limit: Maximum results
            category: Optional category filter
            
        Returns:
            Formatted string of search results
        """
        results = TunepsRAGService.search(query, limit, category)
        
        if not results:
            return "Aucun appel d'offre trouvé correspondant à votre recherche."
        
        formatted_chunks: List[str] = []
        
        for r in results:
            payload = r.get("payload", {})
            text = payload.get("text", "")
            reference = payload.get("tender_reference", "unknown")
            title = payload.get("title", "")
            score = r.get("score", 0)
            
            chunk_text = f"[Réf: {reference}] {title}\n(score: {score:.3f})\n{text}"
            formatted_chunks.append(chunk_text)
        
        return "\n\n---\n\n".join(formatted_chunks)
    
    @staticmethod
    def get_stats() -> Dict[str, Any]:
        """Get RAG service statistics."""
        return TunepsQdrantService.get_collection_stats()
