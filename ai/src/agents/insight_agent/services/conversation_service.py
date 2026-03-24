# ai/src/agents/insight_agent/services/conversation_service.py
import json
import time
from typing import Optional, Tuple, List, AsyncGenerator

from fastapi import HTTPException
from langchain_core.messages import HumanMessage
from langchain_community.chat_message_histories import SQLChatMessageHistory
from sqlalchemy.orm import Session

from ..agent.agent import create_insight_agent
from ..db.models import InsightConversation, InsightChart
from ..tools.report import set_tool_context, clear_tool_context
from ..utils.logger import log

from ai.src.data.db import engine
from ai.src.platform_core.services.title_service import generate_conversation_title


def create_conversation(user_id: str, title: str, db: Session) -> InsightConversation:
    """Create a new insight conversation"""
    log.info(f"[CONVERSATION_SERVICE] Creating conversation - user_id: {user_id}")
    
    conversation = InsightConversation(
        user_id=user_id,
        title=generate_conversation_title(title) if title else None
    )
    
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    
    log.info(f"[CONVERSATION_SERVICE] Conversation created - id: {conversation.id}")
    return conversation


def get_conversation(conversation_id: str, user_id: str, db: Session) -> InsightConversation:
    """Get a conversation by ID, verifying ownership"""
    log.debug(f"[CONVERSATION_SERVICE] Getting conversation - id: {conversation_id}")
    
    conversation = db.query(InsightConversation).filter(
        InsightConversation.id == conversation_id,
        InsightConversation.user_id == user_id
    ).first()
    
    if not conversation:
        log.warning(f"[CONVERSATION_SERVICE] Conversation not found - id: {conversation_id}")
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    return conversation


def list_conversations(
    user_id: str, 
    db: Session, 
    limit: int = 50, 
    offset: int = 0
) -> Tuple[List[InsightConversation], int]:
    """List conversations for a user with pagination"""
    log.debug(f"[CONVERSATION_SERVICE] Listing conversations - user_id: {user_id}")
    
    query = db.query(InsightConversation).filter(InsightConversation.user_id == user_id)
    total = query.count()
    
    conversations = query.order_by(
        InsightConversation.updated_at.desc()
    ).offset(offset).limit(limit).all()
    
    log.info(f"[CONVERSATION_SERVICE] Found {len(conversations)} conversations")
    return conversations, total


def delete_conversation(conversation_id: str, user_id: str, db: Session) -> None:
    """Delete a conversation"""
    log.info(f"[CONVERSATION_SERVICE] Deleting conversation - id: {conversation_id}")
    
    conversation = get_conversation(conversation_id, user_id, db)
    
    db.delete(conversation)
    db.commit()
    
    log.info(f"[CONVERSATION_SERVICE] Conversation deleted - id: {conversation_id}")


def save_report(conversation_id: str, html_content: str, db: Session) -> None:
    """Save report HTML to conversation"""
    log.info(f"[CONVERSATION_SERVICE] Saving report - conversation_id: {conversation_id}")
    
    conversation = db.query(InsightConversation).filter(
        InsightConversation.id == conversation_id
    ).first()
    
    if conversation:
        conversation.latest_report_html = html_content
        db.commit()
        log.info(f"[CONVERSATION_SERVICE] Report saved - conversation_id: {conversation_id}")
    else:
        log.warning(f"[CONVERSATION_SERVICE] Conversation not found for report - id: {conversation_id}")


def get_report(conversation_id: str, db: Session) -> Optional[str]:
    """Get report HTML from conversation"""
    conversation = db.query(InsightConversation).filter(
        InsightConversation.id == conversation_id
    ).first()
    
    if conversation:
        return conversation.latest_report_html
    return None


def save_swot(conversation_id: str, html_content: str, db: Session) -> None:
    """Save SWOT HTML to conversation"""
    log.info(f"[CONVERSATION_SERVICE] Saving SWOT - conversation_id: {conversation_id}")
    
    conversation = db.query(InsightConversation).filter(
        InsightConversation.id == conversation_id
    ).first()
    
    if conversation:
        conversation.latest_swot_html = html_content
        db.commit()
        log.info(f"[CONVERSATION_SERVICE] SWOT saved - conversation_id: {conversation_id}")
    else:
        log.warning(f"[CONVERSATION_SERVICE] Conversation not found for SWOT - id: {conversation_id}")


def get_swot(conversation_id: str, db: Session) -> Optional[str]:
    """Get SWOT HTML from conversation"""
    conversation = db.query(InsightConversation).filter(
        InsightConversation.id == conversation_id
    ).first()
    
    if conversation:
        return conversation.latest_swot_html
    return None


def save_chart_html(conversation_id: str, html_content: str, db: Session) -> None:
    """Save interactive chart HTML to conversation"""
    log.info(f"[CONVERSATION_SERVICE] Saving chart HTML - conversation_id: {conversation_id}")
    
    conversation = db.query(InsightConversation).filter(
        InsightConversation.id == conversation_id
    ).first()
    
    if conversation:
        conversation.latest_chart_html = html_content
        db.commit()
        log.info(f"[CONVERSATION_SERVICE] Chart HTML saved - conversation_id: {conversation_id}")
    else:
        log.warning(f"[CONVERSATION_SERVICE] Conversation not found for chart - id: {conversation_id}")


def get_chart_html(conversation_id: str, db: Session) -> Optional[str]:
    """Get interactive chart HTML from conversation"""
    conversation = db.query(InsightConversation).filter(
        InsightConversation.id == conversation_id
    ).first()
    
    if conversation:
        return conversation.latest_chart_html
    return None


def save_chart_image(conversation_id: str, base64_content: str, db: Session) -> None:
    """Save static chart image as base64 to conversation"""
    log.info(f"[CONVERSATION_SERVICE] Saving chart image - conversation_id: {conversation_id}")
    
    conversation = db.query(InsightConversation).filter(
        InsightConversation.id == conversation_id
    ).first()
    
    if conversation:
        conversation.latest_chart_image = base64_content
        db.commit()
        log.info(f"[CONVERSATION_SERVICE] Chart image saved - conversation_id: {conversation_id}")
    else:
        log.warning(f"[CONVERSATION_SERVICE] Conversation not found for chart image - id: {conversation_id}")


def get_chart_image(conversation_id: str, db: Session) -> Optional[str]:
    """Get static chart image (base64) from conversation"""
    conversation = db.query(InsightConversation).filter(
        InsightConversation.id == conversation_id
    ).first()
    
    if conversation:
        return conversation.latest_chart_image
    return None


def save_chart(
    conversation_id: str, 
    content: str, 
    chart_type: str, 
    db: Session, 
    title: str = None
) -> None:
    """Save a chart (HTML or Image) to the conversation history."""
    log.info(f"[CONVERSATION_SERVICE] Saving chart - conversation_id: {conversation_id}, type: {chart_type}")
    
    # 1. Update the latest pointers in InsightConversation for backward compatibility
    conversation = db.query(InsightConversation).filter(
        InsightConversation.id == conversation_id
    ).first()
    
    if conversation:
        if chart_type == 'html':
            conversation.latest_chart_html = content
        else:
            conversation.latest_chart_image = content
        
        # 2. Add to InsightChart table for multiple charts support
        chart = InsightChart(
            conversation_id=conversation_id,
            title=title or "Generated Chart",
            chart_type=chart_type,
            content=content
        )
        db.add(chart)
        db.commit()
        log.info(f"[CONVERSATION_SERVICE] Chart saved successfully - conversation_id: {conversation_id}")
    else:
        log.warning(f"[CONVERSATION_SERVICE] Conversation not found for chart - id: {conversation_id}")


def get_conversation_charts(conversation_id: str, db: Session) -> List[InsightChart]:
    """Retrieve all charts for a given conversation."""
    return db.query(InsightChart).filter(
        InsightChart.conversation_id == conversation_id
    ).order_by(InsightChart.created_at.asc()).all()


def clear_conversation_charts(conversation_id: str, db: Session) -> None:
    """Delete all charts for a given conversation."""
    db.query(InsightChart).filter(InsightChart.conversation_id == conversation_id).delete()
    db.commit()
    log.info(f"[CONVERSATION_SERVICE] Cleared charts for conversation: {conversation_id}")


def get_chat_history(conversation_id: str) -> SQLChatMessageHistory:
    """Get chat history for a conversation from database."""
    return SQLChatMessageHistory(
        session_id=conversation_id,
        connection=engine,
        table_name="insight_chat"
    )


def get_conversation_messages(conversation_id: str):
    """Get all messages from a conversation as a list of Message objects."""
    from langchain_core.messages import AIMessage
    from ..api.schemas.schemas import Message, HistoryResponse
    
    chat_history = get_chat_history(conversation_id)
    messages = []
    
    for msg in chat_history.messages:
        role = "assistant" if isinstance(msg, AIMessage) else "user"
        messages.append(Message(role=role, content=msg.content))
    
    log.info(f"[CONVERSATION_SERVICE] Retrieved {len(messages)} messages - conversation_id: {conversation_id}")
    return HistoryResponse(conversation_id=conversation_id, messages=messages)


_TOOL_LABELS = {
    "web_search": "Recherche web...",
    "tavily_search_results_json": "Recherche web...",
    "generate_full_report": "Génération du rapport...",
    "generate_swot": "Analyse SWOT...",
    "show_graphics": "Création des visualisations...",
    "show_graph": "Création du graphique...",
    "scrape_website": "Extraction de données web...",
}


def _tool_label(tool_name: str, event: str) -> str:
    """Get a user-friendly label for a tool event."""
    if event == "end":
        mapping = {
            "web_search": "Recherche web terminée",
            "tavily_search_results_json": "Recherche web terminée",
            "generate_full_report": "Rapport généré",
            "generate_swot": "Analyse SWOT terminée",
            "show_graphics": "Visualisations créées",
            "show_graph": "Graphique créé",
            "scrape_website": "Extraction terminée",
        }
        return mapping.get(tool_name, f"{tool_name} terminé")
    return _TOOL_LABELS.get(tool_name, f"{tool_name}...")


def _emit(data: dict) -> str:
    """Serialize a dict to a NDJSON line."""
    return json.dumps(data, ensure_ascii=False) + "\n"


async def stream_agent_response(
    conversation_id: str,
    question: str,
    db: Session,
) -> AsyncGenerator[str, None]:
    """ Async generator that streams agent response tokens as NDJSON """
    log.info(f"[CONVERSATION_SERVICE] Streaming for conversation: {conversation_id}")

    # Set tool context for report persistence
    set_tool_context(conversation_id, db)

    try:
        # Get chat history from database
        chat_history = get_chat_history(conversation_id)

        # Load existing messages
        messages = chat_history.messages.copy()

        # Add the new question
        messages.append(HumanMessage(content=question))

        log.debug(f"[CONVERSATION_SERVICE] Passing {len(messages)} messages to agent")

        # Save user message before streaming
        chat_history.add_user_message(question)

        # Create agent
        agent = create_insight_agent()

        # Accumulate full response
        full_response = ""
        step_start_times = {}

        # Stream tokens using astream_events
        async for event in agent.astream_events(
            {"messages": messages},
            version="v2"
        ):
            kind = event["event"]

            if kind == "on_chat_model_stream":
                chunk = event["data"].get("chunk")
                if chunk and hasattr(chunk, "content") and chunk.content:
                    full_response += chunk.content
                    yield _emit({"type": "token", "content": chunk.content})

            elif kind == "on_tool_start":
                run_id = str(event.get("run_id", ""))
                tool_name = event.get("name", "unknown")
                step_start_times[run_id] = time.time()
                log.debug(f"[CONVERSATION_SERVICE] Tool start: {tool_name} ({run_id})")
                yield _emit({
                    "type": "step",
                    "event": "start",
                    "id": run_id,
                    "name": tool_name,
                    "label": _tool_label(tool_name, "start"),
                })

            elif kind == "on_tool_end":
                run_id = str(event.get("run_id", ""))
                tool_name = event.get("name", "unknown")
                started = step_start_times.pop(run_id, None)
                duration_ms = int((time.time() - started) * 1000) if started else None
                log.debug(f"[CONVERSATION_SERVICE] Tool end: {tool_name} ({run_id}) - {duration_ms}ms")
                yield _emit({
                    "type": "step",
                    "event": "end",
                    "id": run_id,
                    "name": tool_name,
                    "label": _tool_label(tool_name, "end"),
                    "duration_ms": duration_ms,
                })

        # Save AI response after streaming completes
        if full_response:
            chat_history.add_ai_message(full_response)
            log.info(f"[CONVERSATION_SERVICE] Stream complete, saved {len(full_response)} chars")
    finally:
        clear_tool_context()


async def run_agent_non_streaming(
    conversation_id: str,
    question: str,
    db: Session,
) -> str:
    """ Run agent and collect full response (non-streaming mode) """
    log.info(f"[CONVERSATION_SERVICE] Non-streaming run for conversation: {conversation_id}")
    
    # Collect all chunks
    full_response = ""
    async for chunk in stream_agent_response(conversation_id, question, db):
        full_response += chunk
    
    return full_response
