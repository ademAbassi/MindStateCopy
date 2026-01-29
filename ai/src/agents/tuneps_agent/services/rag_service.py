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
        
        # Classification (CRITICAL for matching)
        if tender.category:
            sections.append(f"Catégorie: {tender.category}")
        if tender.subcategory:
            sections.append(f"Sous-catégorie: {tender.subcategory}")
        if tender.classification_produit:
            sections.append(f"Classification produit: {tender.classification_produit}")
        
        # Tender process info (IMPORTANT for conversational queries)
        if tender.mode_passation:
            sections.append(f"Mode de passation: {tender.mode_passation}")
        if tender.source_financement:
            sections.append(f"Source de financement: {tender.source_financement}")
        if tender.nature_prix:
            sections.append(f"Nature du prix: {tender.nature_prix}")
        if tender.methodologie_evaluation:
            sections.append(f"Méthodologie d'évaluation: {tender.methodologie_evaluation}")
        
        # Flags (IMPORTANT for filtering)
        if tender.marche_cadre is not None:
            sections.append(f"Marché cadre: {'Oui' if tender.marche_cadre else 'Non'}")
        if tender.possibilite_groupement is not None:
            sections.append(f"Possibilité de groupement: {'Oui' if tender.possibilite_groupement else 'Non'}")
        
        # Dates
        if tender.publication_date:
            sections.append(f"Date de publication: {tender.publication_date.strftime('%d/%m/%Y')}")
        if tender.deadline:
            sections.append(f"Date limite: {tender.deadline.strftime('%d/%m/%Y')}")
        if tender.opening_date:
            sections.append(f"Date d'ouverture: {tender.opening_date.strftime('%d/%m/%Y')}")
        
        # Financial info
        if tender.total_cautionnement:
            sections.append(f"Cautionnement total: {tender.total_cautionnement} {tender.total_cautionnement_currency or 'TND'}")
        if tender.prix_cahier_charges:
            sections.append(f"Prix du cahier des charges: {tender.prix_cahier_charges} TND")
        if tender.duree_validite:
            sections.append(f"Durée de validité de l'offre: {tender.duree_validite} jours")
        
        # Location
        if tender.region:
            sections.append(f"Région: {tender.region}")
        
        # Lots info (CRITICAL for matching)
        if tender.nombre_lots:
            sections.append(f"Nombre de lots: {tender.nombre_lots}")
        
        # Contact (useful but not critical)
        if tender.responsable:
            sections.append(f"Responsable: {tender.responsable}")
        if tender.adresse_reception:
            sections.append(f"Adresse de réception: {tender.adresse_reception}")
        
        # Documents
        if tender.documents_required:
            sections.append(f"\nDocuments requis:\n{tender.documents_required}")
        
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
        
        # Build metadata (enriched for filtering and matching)
        metadata = {
            "title": tender.title or "",
            "organization": tender.organization or "",
            "category": tender.category or "",
            "subcategory": tender.subcategory or "",
            "classification_produit": tender.classification_produit or "",
            "deadline": tender.deadline.isoformat() if tender.deadline else "",
            "publication_date": tender.publication_date.isoformat() if tender.publication_date else "",
            "opening_date": tender.opening_date.isoformat() if tender.opening_date else "",
            "currency": tender.currency or "TND",
            "region": tender.region or "",
            "url": tender.url or "",
            "status": tender.status or "active",
            # New fields for matching and filtering
            "mode_passation": tender.mode_passation or "",
            "source_financement": tender.source_financement or "",
            "nature_prix": tender.nature_prix or "",
            "methodologie_evaluation": tender.methodologie_evaluation or "",
            "marche_cadre": tender.marche_cadre if tender.marche_cadre is not None else False,
            "possibilite_groupement": tender.possibilite_groupement if tender.possibilite_groupement is not None else False,
            "total_cautionnement": tender.total_cautionnement or 0.0,
            "total_cautionnement_currency": tender.total_cautionnement_currency or "TND",
            "nombre_lots": tender.nombre_lots or 0,
            "duree_validite": tender.duree_validite or 0,
            "prix_cahier_charges": tender.prix_cahier_charges or 0.0,
        }
        
        # Insert into Qdrant
        count = TunepsQdrantService.insert_tender_vectors(
            tender_reference=tender.reference,
            chunks=chunks,
            metadata=metadata
        )
        
        log.info(f"Indexed {count} chunks for tender {tender.reference}")
        return count
    
    def index_tender_lots(self, tender_reference: str, db: Session) -> int:
        """
        Index tender lots as separate chunks for detailed matching.
        
        Args:
            tender_reference: Tender reference
            db: Database session
            
        Returns:
            Number of lot chunks indexed
        """
        from ..db.models import TenderLot
        
        # Get lots for this tender
        lots = db.query(TenderLot).filter(TenderLot.tender_reference == tender_reference).all()
        
        if not lots:
            log.debug(f"No lots found for tender {tender_reference}")
            return 0
        
        total_indexed = 0
        
        for lot in lots:
            # Prepare lot content
            lot_sections = [
                f"Référence tender: {tender_reference}",
                f"Lot n°{lot.lot_number}",
                f"Objet: {lot.objet or ''}",
            ]
            
            if lot.type_evaluation:
                lot_sections.append(f"Type d'évaluation: {lot.type_evaluation}")
            if lot.cautionnement_amount:
                lot_sections.append(f"Cautionnement: {lot.cautionnement_amount} {lot.cautionnement_currency or 'TND'}")
            
            lot_content = "\n".join(lot_sections)
            lot_chunks = self.chunk_content(lot_content)
            
            if not lot_chunks:
                continue
            
            # Build lot metadata
            lot_metadata = {
                "tender_reference": tender_reference,
                "lot_number": lot.lot_number,
                "objet": lot.objet or "",
                "type_evaluation": lot.type_evaluation or "",
                "cautionnement_amount": lot.cautionnement_amount or 0.0,
                "is_lot": True,  # Flag to identify lot chunks
            }
            
            # Insert lot chunks
            count = TunepsQdrantService.insert_tender_vectors(
                tender_reference=f"{tender_reference}_lot_{lot.lot_number}",
                chunks=lot_chunks,
                metadata=lot_metadata
            )
            
            total_indexed += count
        
        log.info(f"Indexed {total_indexed} lot chunks for tender {tender_reference}")
        return total_indexed
    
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
        organization: str = None,
        region: str = None,
        possibilite_groupement: bool = None,
        marche_cadre: bool = None,
        max_cautionnement: float = None,
        min_lots: int = None
    ) -> List[Dict[str, Any]]:
        """
        Search for relevant tender chunks.
        
        Args:
            query: Search query in natural language
            limit: Maximum results
            category: Optional category filter
            organization: Optional organization filter
            region: Optional region filter
            possibilite_groupement: Filter by groupement possibility
            marche_cadre: Filter by marche cadre
            max_cautionnement: Maximum cautionnement amount
            min_lots: Minimum number of lots
            
        Returns:
            List of matching results with metadata
        """
        limit = limit or RAG_SEARCH_LIMIT
        
        results = TunepsQdrantService.search(
            query=query,
            limit=limit,
            category=category,
            organization=organization,
            region=region,
            possibilite_groupement=possibilite_groupement,
            marche_cadre=marche_cadre,
            max_cautionnement=max_cautionnement,
            min_lots=min_lots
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
