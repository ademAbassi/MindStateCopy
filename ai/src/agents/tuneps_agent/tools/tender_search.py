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
        description="Natural language search for tenders. Ex: 'hospital construction', 'IT equipment supply'"
    )
    category: Optional[str] = Field(
        None,
        description="Category filter: Construction, Supplies, Services, IT, Healthcare, Education, Transport, Energy, Agriculture"
    )
    region: Optional[str] = Field(
        None,
        description="Region filter: BEJA, MAHDIA, NABEUL, MONASTIR, SOUSSE, KAIROUAN, SIDI BOUZID, etc."
    )
    organization: Optional[str] = Field(
        None,
        description="Purchasing organization filter, ex: 'Gouvernorat de Beja', 'Hôpital', etc."
    )
    possibilite_groupement: Optional[bool] = Field(
        None,
        description="Filter by grouping possibility (True/False)"
    )
    marche_cadre: Optional[bool] = Field(
        None,
        description="Filter by framework agreement (True/False)"
    )
    max_cautionnement: Optional[float] = Field(
        None,
        description="Maximum accepted deposit amount (in TND), ex: 50000"
    )
    min_lots: Optional[int] = Field(
        None,
        description="Minimum number of lots, ex: 2 for multi-lot tenders"
    )
    max_results: Optional[int] = Field(
        5,
        description="Maximum number of results to return (1-10)",
        ge=1,
        le=10
    )


def search_tenders_func(
    query: str,
    category: Optional[str] = None,
    region: Optional[str] = None,
    organization: Optional[str] = None,
    possibilite_groupement: Optional[bool] = None,
    marche_cadre: Optional[bool] = None,
    max_cautionnement: Optional[float] = None,
    min_lots: Optional[int] = None,
    max_results: int = 5
) -> str:
    """
    Search for public tenders matching the query.
    
    Uses semantic search over indexed TUNEPS tender data to find
    relevant opportunities based on natural language queries.
    """
    log.info(f"[TENDER_SEARCH] Searching: {query[:50]}... (filters: category={category}, region={region}, org={organization}, groupement={possibilite_groupement}, cadre={marche_cadre}, max_caut={max_cautionnement}, min_lots={min_lots})")
    
    # Perform RAG search
    results = TunepsRAGService.search(
        query=query,
        limit=max_results,
        category=category,
        region=region,
        organization=organization,
        possibilite_groupement=possibilite_groupement,
        marche_cadre=marche_cadre,
        max_cautionnement=max_cautionnement,
        min_lots=min_lots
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
    if region:
        header += f"📍 Région: {region}\n"
    header += f"📊 {len(formatted_results)} appel(s) d'offre trouvé(s)\n\n"
    
    return header + "\n\n---\n\n".join(formatted_results)


# Create the tool
search_tenders_tool = StructuredTool(
    name="search_tenders",
    description=(
        "Search for public tenders in the TUNEPS database. "
        "Use this function to find public procurement opportunities "
        "matching user criteria (keywords, category, region, budget filters, etc.)."
    ),
    func=search_tenders_func,
    args_schema=TenderSearchInput,
)
