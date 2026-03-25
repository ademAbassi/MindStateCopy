"""
CRM Agent — Main entry point.
"""
from langchain.agents import create_agent

from ..llm_client import streaming_llm
from ..prompt import CRM_SYSTEM_PROMPT
from ..streaming import streaming

from ..tools.deal_tools import (
    get_priority_deals, get_deal_details, get_pipeline_summary,
    query_crm_data,
    score_deal_tool, bulk_score_all_deals_tool, get_urgent_deals_from_db_tool,
    create_deal_tool, update_deal_tool, delete_deal_tool,
)
from ..tools.email_tools import crm_prepare_email_tool, crm_confirm_email_tool
from ..utils.logger import log


def create_crm_agent():
    """
    Cree et retourne le CRM Agent avec tous ses tools configures.
    13 StructuredTools : deals, pipeline, scoring, bulk scoring, urgent deals DB,
    SQL, email prepare, email confirm, create deal, update deal, delete deal.

    Returns:
        Agent LangChain pret a l'execution.
    """
    tools = [
        get_priority_deals,            # Classe tous les deals par urgence (live Odoo)
        get_deal_details,              # Details complets d'un deal
        get_pipeline_summary,          # KPIs globaux du pipeline
        query_crm_data,                # SQL SELECT libre sur Odoo
        score_deal_tool,               # Score d'urgence d'un deal specifique
        bulk_score_all_deals_tool,     # Score TOUS les deals et persiste en DB
        get_urgent_deals_from_db_tool, # Lit les deals urgents depuis crm_deal_scores
        crm_prepare_email_tool,        # Genere un brouillon email (sans envoyer)
        crm_confirm_email_tool,        # Envoie l'email apres confirmation utilisateur
        create_deal_tool,              # Cree un nouveau deal dans Odoo
        update_deal_tool,              # Met a jour un deal existant dans Odoo
        delete_deal_tool,              # Supprime / desactive un deal dans Odoo
    ]

    agent = create_agent(
        model=streaming_llm,
        tools=tools,
        system_prompt=CRM_SYSTEM_PROMPT,
    )

    log.info("CRM Agent created with %d tools", len(tools))
    return agent


def run_crm_agent(question: str, emit=None):
    """
    Lance le CRM Agent en mode autonome (sans historique).
    Pour le mode conversationnel, utiliser chat_service.py.

    Args:
        question: Question ou demande de l'utilisateur.
        emit: Callback optionnel (compatibilite API).

    Returns:
        Generator yielding SSE-formatted response chunks.
    """
    log.info("Running CRM Agent for question: %s", question[:100])
    agent = create_crm_agent()
    messages = [{"role": "user", "content": question}]
    return streaming(agent=agent, messages=messages)
