"""
CRM Agent — Chat service (conversationnel).
Pattern identique a generic_agent/services/chat_service_v2.py :
- SQLChatMessageHistory pour persister l'historique
- run_crm_agent_with_history() pour le mode non-streaming
- stream_crm_agent_response() pour le mode streaming (SSE)
- Interception des confirmations email AVANT le LLM
"""
from typing import Optional
from langchain_community.chat_message_histories import SQLChatMessageHistory
from langchain_core.messages import HumanMessage, AIMessageChunk

from ..utils.logger import log
from .agent import create_crm_agent
from ..tools.email_tools import _pending_emails

from ai.src.data.db import engine
from ai.src.agents.govflow_langchain.services.email_service import send_email_graph
from sqlalchemy import text


# ─── Mots de confirmation reconnus ───────────────────────────────────────────

CONFIRMATION_WORDS = {"oui", "yes", "envoie", "confirme", "confirmer", "ok", "go", "send", "envoi", "d'accord", "valide", "c'est bon"}


def _is_confirmation(message: str) -> bool:
    """Detecte si le message est une confirmation d'envoi."""
    return message.strip().lower().rstrip("!.") in CONFIRMATION_WORDS


def _send_pending_email() -> Optional[str]:
    """
    Si un email est en attente, l'envoie et retourne le message de succes.
    Sinon retourne None.
    """
    if not _pending_emails:
        return None

    email_id = list(_pending_emails.keys())[-1]
    pending = _pending_emails.pop(email_id)

    log.info("[CRM_EMAIL] Confirmation interceptee — envoi direct (email_id=%s)", email_id)
    log.info("[CRM_EMAIL] To: %s | Subject: %s", pending["to"], pending["subject"])

    result = send_email_graph(
        to=pending["to"],
        subject=pending["subject"],
        body=pending["html_body"],
        content_type="HTML",
    )

    if result.get("status") == "success":
        log.info("[CRM_EMAIL] Email envoye avec succes a %s", pending["to"])
        return (
            f"Email envoye avec succes !\n\n"
            f"**Destinataire :** {pending['to']}\n"
            f"**Objet :** {pending['subject']}\n"
            f"**Deal :** {pending['deal_name']}"
        )
    else:
        log.error("[CRM_EMAIL] Echec envoi: %s", result.get("message"))
        return f"Echec de l'envoi de l'email : {result.get('message', 'Erreur inconnue')}"


# ─── Chat History ─────────────────────────────────────────────────────────────

def get_crm_chat_history(session_id: str) -> SQLChatMessageHistory:
    """
    Retourne l'historique de conversation CRM pour une session donnee.
    Stocke dans la table 'crm_agent_history' (cree automatiquement).
    """
    return SQLChatMessageHistory(
        session_id=session_id,
        connection=engine,
        table_name="crm_agent_history",
    )


def _update_user_id(session_id: str, user_id: str) -> None:
    """Met a jour le user_id sur les messages de cette session qui n'en ont pas."""
    with engine.connect() as conn:
        conn.execute(
            text(
                "UPDATE crm_agent_history "
                "SET user_id = :user_id "
                "WHERE session_id = :session_id AND user_id IS NULL"
            ),
            {"user_id": user_id, "session_id": session_id},
        )
        conn.commit()


# ─── Non-streaming ────────────────────────────────────────────────────────────

def run_crm_agent_with_history(session_id: str, message: str, user_id: Optional[str] = None) -> str:
    """
    Execute le CRM agent en mode non-streaming avec historique persistant.
    Intercepte les confirmations email avant de passer au LLM.
    """
    chat_history = get_crm_chat_history(session_id)
    chat_history.add_user_message(message)
    if user_id:
        _update_user_id(session_id, user_id)

    # INTERCEPTION: Si confirmation + email en attente → envoyer directement
    if _is_confirmation(message) and _pending_emails:
        reply = _send_pending_email()
        if reply:
            chat_history.add_ai_message(reply)
            if user_id:
                _update_user_id(session_id, user_id)
            log.info("[CRM_CHAT] Email sent via interception - session: %s", session_id)
            return reply

    # Sinon, passer au LLM agent normalement
    all_messages = chat_history.messages
    log.info("[CRM_CHAT] Running agent - session: %s, messages in history: %d", session_id, len(all_messages))

    agent = create_crm_agent()
    result = agent.invoke({"messages": all_messages})

    ai_reply = result["messages"][-1].content if result.get("messages") else "Pas de reponse."
    chat_history.add_ai_message(ai_reply)
    if user_id:
        _update_user_id(session_id, user_id)

    log.info("[CRM_CHAT] Agent response saved - session: %s, length: %d", session_id, len(ai_reply))
    return ai_reply


# ─── Streaming ─────────────────────────────────────────────────────────────────
async def stream_crm_agent_response(session_id: str, message: str, user_id: Optional[str] = None):
    """
    Async generator qui stream la reponse du CRM agent token par token.
    Intercepte les confirmations email avant de passer au LLM.
    """
    chat_history = get_crm_chat_history(session_id)
    chat_history.add_user_message(message)
    if user_id:
        _update_user_id(session_id, user_id)

    # INTERCEPTION: Si confirmation + email en attente → envoyer directement
    if _is_confirmation(message) and _pending_emails:
        reply = _send_pending_email()
        if reply:
            chat_history.add_ai_message(reply)
            if user_id:
                _update_user_id(session_id, user_id)
            log.info("[CRM_CHAT] Email sent via interception (streaming) - session: %s", session_id)
            yield reply
            return

    # Sinon, streamer via l'agent LLM normalement
    all_messages = chat_history.messages
    log.info("[CRM_CHAT] Streaming agent - session: %s, messages in history: %d", session_id, len(all_messages))

    agent = create_crm_agent()
    full_response = ""

    async for event in agent.astream_events(
        {"messages": all_messages},
        version="v2",
    ):
        if event["event"] == "on_chat_model_stream":
            chunk = event["data"].get("chunk")
            if chunk and hasattr(chunk, "content") and chunk.content:
                content = chunk.content
                if isinstance(content, list):
                    text_content = "".join(
                        block.get("text", "") if isinstance(block, dict) else str(block)
                        for block in content
                    )
                else:
                    text_content = content

                if text_content:
                    full_response += text_content
                    yield text_content

    if full_response:
        chat_history.add_ai_message(full_response)
        if user_id:
            _update_user_id(session_id, user_id)
        log.info("[CRM_CHAT] Stream complete, saved %d chars - session: %s", len(full_response), session_id)
