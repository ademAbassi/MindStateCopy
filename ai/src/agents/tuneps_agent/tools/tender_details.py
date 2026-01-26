# ai/src/agents/tuneps_agent/tools/tender_details.py
"""
Tool for getting detailed information about a specific tender.
"""
from typing import Optional
from pydantic import BaseModel, Field
from langchain_core.tools import StructuredTool
from sqlalchemy.orm import Session

from ..db.models import Tender
from ..utils.logger import log
from ai.src.data.db import SessionLocal


class TenderDetailsInput(BaseModel):
    """Input schema for tender details tool."""
    reference: str = Field(
        ...,
        description="Numéro de référence de l'appel d'offre à consulter"
    )


def get_tender_details_func(reference: str) -> str:
    """
    Get detailed information about a specific tender by reference.
    
    Retrieves all available information from the database for the
    specified tender reference.
    """
    log.info(f"[TENDER_DETAILS] Getting details for: {reference}")
    
    db: Session = SessionLocal()
    
    try:
        # Query tender by reference
        tender = db.query(Tender).filter(
            Tender.reference == reference
        ).first()
        
        if not tender:
            # Try partial match
            tender = db.query(Tender).filter(
                Tender.reference.ilike(f"%{reference}%")
            ).first()
        
        if not tender:
            log.info(f"[TENDER_DETAILS] Tender not found: {reference}")
            return f"❌ Appel d'offre non trouvé pour la référence: {reference}"
        
        # Format detailed response
        details = f"""📋 **Appel d'Offre: {tender.reference}**

## Informations Générales
• **Titre:** {tender.title or 'Non spécifié'}
• **Statut:** {tender.status or 'Actif'}

## Acheteur
• **Organisme:** {tender.organization or 'Non spécifié'}
• **Région:** {tender.region or 'Non spécifié'}

## Classification
• **Catégorie:** {tender.category or 'Non catégorisé'}
• **Sous-catégorie:** {tender.subcategory or 'Non spécifié'}

## Dates Importantes
• **Publication:** {tender.publication_date.strftime('%d/%m/%Y') if tender.publication_date else 'Non spécifié'}
• **Date limite de soumission:** {tender.deadline.strftime('%d/%m/%Y %H:%M') if tender.deadline else 'Non spécifié'}
• **Ouverture des plis:** {tender.opening_date.strftime('%d/%m/%Y') if tender.opening_date else 'Non spécifié'}

## Informations Financières
• **Devise:** {tender.currency or 'TND'}
"""
        

        
        if tender.documents_required:
            details += f"""
## Documents Requis
{tender.documents_required}
"""
        
        if tender.url:
            details += f"""
## Lien Source
🔗 {tender.url}
"""
        
        log.info(f"[TENDER_DETAILS] Successfully retrieved details for: {reference}")
        return details
        
    except Exception as e:
        log.error(f"[TENDER_DETAILS] Error getting details: {e}")
        return f"❌ Erreur lors de la récupération des détails: {str(e)}"
    
    finally:
        db.close()


# Create the tool
get_tender_details_tool = StructuredTool(
    name="get_tender_details",
    description=(
        "Obtenir les détails complets d'un appel d'offre spécifique par son numéro de référence. "
        "Utilisez cette fonction après avoir trouvé un appel d'offre intéressant avec search_tenders."
    ),
    func=get_tender_details_func,
    args_schema=TenderDetailsInput,
)
