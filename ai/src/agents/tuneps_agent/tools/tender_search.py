# ai/src/agents/tuneps_agent/tools/tender_search.py
"""
RAG search tool for TUNEPS tenders.
"""
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field
from langchain_core.tools import StructuredTool

from ..services.rag_service import TunepsRAGService
from ..utils.logger import log


class TenderSearchInput(BaseModel):
    """Input schema for tender search tool."""
    query: str = Field(
        ...,
        description="Recherche en langage naturel des appels d'offres. Ex: 'construction d'un hôpital', 'fourniture de matériel informatique'"
    )
    category: Optional[str] = Field(
        None,
        description="Catégorie pour filtrer: BTP, Fournitures, Services, IT, Santé, Éducation, Transport, Énergie, Agriculture"
    )
    max_results: Optional[int] = Field(
        5,
        description="Nombre maximum de résultats à retourner (1-10)",
        ge=1,
        le=10
    )


def search_tenders_func(
    query: str,
    category: Optional[str] = None,
    max_results: int = 5
) -> str:
    """
    Search for public tenders matching the query.
    
    Uses semantic search over indexed TUNEPS tender data to find
    relevant opportunities based on natural language queries.
    """
    log.info(f"[TENDER_SEARCH] Searching: {query[:50]}... (category={category}, limit={max_results})")
    
    # Perform RAG search
    results = TunepsRAGService.search(
        query=query,
        limit=max_results,
        category=category
    )
    
    if not results:
        log.info("[TENDER_SEARCH] No results found")
        return (
            f"Aucun appel d'offre trouvé pour '{query}'.\n"
            "Suggestions: essayez des termes plus généraux ou une catégorie différente."
        )
    
    # Format results
    formatted_results: List[str] = []
    seen_references = set()
    
    for r in results:
        payload = r.get("payload", {})
        reference = payload.get("tender_reference", "N/A")
        
        # Deduplicate by reference (multiple chunks may match same tender)
        if reference in seen_references:
            continue
        seen_references.add(reference)
        
        title = payload.get("title", "Sans titre")
        organization = payload.get("organization", "Non spécifié")
        cat = payload.get("category", "Non catégorisé")
        deadline = payload.get("deadline", "Non spécifié")
        url = payload.get("url", "")
        score = r.get("score", 0)
        text = payload.get("text", "")[:300]  # Truncate text
        
        result_text = f"""📋 **Réf: {reference}**
• Titre: {title}
• Acheteur: {organization}
• Catégorie: {cat}
• Date limite: {deadline}
• Pertinence: {score:.0%}
{f'• Lien: {url}' if url else ''}
• Extrait: {text}..."""
        
        formatted_results.append(result_text)
    
    log.info(f"[TENDER_SEARCH] Found {len(formatted_results)} unique tenders")
    
    header = f"🔍 **Résultats pour: {query}**\n"
    if category:
        header += f"📁 Catégorie: {category}\n"
    header += f"📊 {len(formatted_results)} appel(s) d'offre trouvé(s)\n\n"
    
    return header + "\n\n---\n\n".join(formatted_results)


# Create the tool
search_tenders_tool = StructuredTool(
    name="search_tenders",
    description=(
        "Rechercher des appels d'offres publics dans la base de données TUNEPS. "
        "Utilisez cette fonction pour trouver des opportunités de marchés publics "
        "correspondant aux critères de l'utilisateur (mots-clés, catégorie, etc.)."
    ),
    func=search_tenders_func,
    args_schema=TenderSearchInput,
)
