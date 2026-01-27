# ai/src/generic_agents/services/summarizer.py
import os
from datetime import datetime
import json
from typing import List, Dict, Any, Optional
from openai import OpenAI
from langchain_core.messages import BaseMessage
from sqlalchemy.orm import Session

from ..db.models import Conversation
from ..utils.logger import log

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY_GENERIC_AGENT"))

# Configuration
SUMMARIZER_MODEL = "gpt-4o-mini"
LIVE_BUFFER_SIZE = 10       # Keep last N messages as raw history
SUMMARIZE_THRESHOLD = 20    # Trigger summarization when total messages exceed this


def get_summarization_prompt() -> str:
    return """You are a data archivist. Summarize the following chat history between an AI agent and a user.
        
        ## RULES (MUST FOLLOW):
        
        1. **PRESERVE EXACTLY** - Keep all of these unchanged:
           - IDs (user IDs, patient IDs, order numbers, reference codes)
           - Names (people, medications, products, companies)
           - Numbers (amounts, dosages, quantities, prices)
           - Dates and times
           - Technical terms and specific values
        
        2. **IDENTIFY** - Clearly note:
           - Any unresolved requests or pending actions
           - Current conversation state/context
           - User's main objectives or questions
        
        3. **REMOVE** - Compress away:
           - Greetings and polite filler ("Hello", "Thank you", "I'd be happy to help")
           - Repetitive clarifications
           - Agent's verbose explanations (keep conclusions only)
        
        4. **OUTPUT FORMAT** - Use this exact structure:
        ```
        ## Current State
        - [Active topic/task being discussed]
        - [Any pending actions or unresolved items]
        
        ## Key Entities
        - [List IDs, names, values that must be remembered]
        
        ## Historical Context
        - [Bullet points of important past exchanges, decisions, or facts]
        ```
        
        ## CHAT HISTORY TO SUMMARIZE:
    """


def format_messages_for_summary(messages: List[BaseMessage]) -> str:
    """ Format LangChain messages into a readable string for summarization """
    formatted = []
    for msg in messages:
        role = msg.type.upper()  # "human" -> "HUMAN", "ai" -> "AI"
        content = msg.content
        formatted.append(f"[{role}]: {content}")
    return "\n\n".join(formatted)


def summarize_messages(
    messages: List[BaseMessage],
    existing_summary: Optional[str] = None
) -> str:
    """ Summarize a list of messages using GPT-4o-mini """
    log.info(f"[SUMMARIZER] Summarizing {len(messages)} messages")
    
    # Build the prompt
    prompt = get_summarization_prompt()
    
    # Include existing summary if present
    if existing_summary:
        prompt += f"\n## EXISTING SUMMARY (incorporate this):\n{existing_summary}\n\n## NEW MESSAGES TO ADD:\n"
    
    # Add the messages
    prompt += format_messages_for_summary(messages)
    
    try:
        response = client.chat.completions.create(
            model=SUMMARIZER_MODEL,
            messages=[
                {"role": "system", "content": "You are a precise data archivist. Follow the summarization rules exactly."},
                {"role": "user", "content": prompt}
            ],
            temperature=0.3,  # Low temperature for consistent, factual output
            max_tokens=1000
        )
        
        summary = response.choices[0].message.content
        log.info(f"[SUMMARIZER] Generated summary: {len(summary)} chars")
        return summary
        
    except Exception as e:
        log.info(f"[SUMMARIZER] Summarization failed: {str(e)}")
        raise


def extract_metadata(summary: str) -> Dict[str, Any]:
    """
    Extract key entities from summary for quick access.
    
    Returns a dict with extracted entities like:
    {
        "entities": ["patient_123", "aspirin 100mg"],
        "pending_actions": ["waiting for lab results"],
        "last_topic": "medication inquiry"
    }
    """
    log.info("[SUMMARIZER] Extracting metadata from summary")
    
    try:
        response = client.chat.completions.create(
            model=SUMMARIZER_MODEL,
            messages=[
                {
                    "role": "system", 
                    "content": "Extract structured data from the summary. Return ONLY valid JSON."
                },
                {
                    "role": "user", 
                    "content": f"""Extract key entities from this conversation summary.
                                
                                Return JSON with these fields:
                                - "entities": array of IDs, names, and specific values mentioned
                                - "pending_actions": array of unresolved items or pending tasks
                                - "last_topic": string describing the current/last topic
                                
                                SUMMARY:
                                {summary}
                                
                                JSON:"""
                }
            ],
            temperature=0,
            max_tokens=500,
            response_format={"type": "json_object"}
        )
        
        metadata = json.loads(response.choices[0].message.content)
        log.info(f"[SUMMARIZER] Extracted metadata: {metadata}")
        return metadata
        
    except Exception as e:
        log.info(f"[SUMMARIZER] Metadata extraction failed: {str(e)}")
        return {"entities": [], "pending_actions": [], "last_topic": "unknown"}


def should_summarize(conversation: Conversation, message_count: int) -> bool:
    """
    Check if conversation needs summarization.
    
    Returns True if:
    - Total messages exceed threshold
    - AND there are unsummarized messages beyond the live buffer
    """
    unsummarized_count = message_count - conversation.summarized_message_count
    return unsummarized_count > LIVE_BUFFER_SIZE


def update_conversation_summary(
    conversation_id: str,
    messages_to_summarize: List[BaseMessage],
    db: Session
) -> None:
    """ Update conversation with new summary """
    log.info(f"[SUMMARIZER] Updating summary for conversation: {conversation_id}")
    
    conversation = db.get(Conversation, conversation_id)
    if not conversation:
        log.info(f"[SUMMARIZER] Conversation not found: {conversation_id}")
        return
    
    # Generate summary (incorporating existing if present)
    new_summary = summarize_messages(
        messages=messages_to_summarize,
        existing_summary=conversation.summary
    )
    
    # Extract metadata
    metadata = extract_metadata(new_summary)
    
    # Update conversation
    conversation.summary = new_summary
    conversation.summary_metadata = metadata
    conversation.last_summarized_at = datetime.utcnow()
    conversation.summarized_message_count += len(messages_to_summarize)
    
    db.commit()
    log.info(f"[SUMMARIZER] Summary updated. Total summarized: {conversation.summarized_message_count} messages")


def maybe_summarize_conversation(
    conversation_id: str,
    db: Session
) -> None:
    """
    Background task: Check if summarization is needed and run it.
    
    This is called AFTER the response is sent to the user,
    so it doesn't add latency to the chat experience.
    
    Logic:
    1. Get total message count
    2. Check if unsummarized messages exceed threshold
    3. If yes, summarize the oldest unsummarized messages
    """
    from ..services.agent import get_chat_history
    
    log.info(f"[SUMMARIZER] Background check for conversation: {conversation_id}")
    
    try:
        conversation = db.get(Conversation, conversation_id)
        if not conversation:
            log.info(f"[SUMMARIZER] Conversation not found: {conversation_id}")
            return
        
        # Get all messages from history
        chat_history = get_chat_history(conversation_id)
        all_messages = chat_history.messages
        total_count = len(all_messages)
        
        log.info(f"[SUMMARIZER] Message counts - Total: {total_count}, Already summarized: {conversation.summarized_message_count}")
        
        # Check if we need to summarize
        if not should_summarize(conversation, total_count):
            log.info(f"[SUMMARIZER] No summarization needed yet")
            return
        
        # Calculate which messages to summarize
        # We want to summarize messages BEFORE the live buffer
        # Example: 25 total, 10 live buffer, 5 already summarized
        # → Summarize messages 5-14 (indices), keep 15-24 as live
        
        already_summarized = conversation.summarized_message_count
        live_buffer_start = total_count - LIVE_BUFFER_SIZE
        
        # Messages to summarize: from already_summarized to live_buffer_start
        if live_buffer_start <= already_summarized:
            log.info(f"[SUMMARIZER] No new messages to summarize")
            return
        
        messages_to_summarize = all_messages[already_summarized:live_buffer_start]
        
        log.info(f"[SUMMARIZER] Summarizing {len(messages_to_summarize)} messages (indices {already_summarized}-{live_buffer_start})")
        
        # Run summarization
        update_conversation_summary(
            conversation_id=conversation_id,
            messages_to_summarize=messages_to_summarize,
            db=db
        )
        
        log.info(f"[SUMMARIZER] Background summarization complete")
        
    except Exception as e:
        log.info(f"[SUMMARIZER] Background summarization failed: {str(e)}")
        # Don't raise - this is a background task, shouldn't crash the app
