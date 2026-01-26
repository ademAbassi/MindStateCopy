# ai/src/agents/tuneps_agent/services/agent.py
"""
TUNEPS LangChain Agent Service.
Creates and manages the RAG-powered agent for public tender Q&A.
"""
from typing import Dict, Any, List

from langchain.agents import create_agent
from langchain_openai import ChatOpenAI
from langchain_community.chat_message_histories import SQLChatMessageHistory
from langchain_core.messages import BaseMessage

from ..config import OPENAI_API_KEY, LLM_MODEL, CHAT_HISTORY_TABLE
from ..prompts import TunepsPrompts
from ..tools import search_tenders_tool, get_tender_details_tool
from ..utils.logger import log

from ai.src.data.db import engine


def create_tuneps_agent(streaming: bool = False):
    """
    Create a fresh TUNEPS agent instance with RAG tools.
    
    Args:
        streaming: Whether to enable streaming responses
        
    Returns:
        Configured LangChain agent
    """
    log.info(f"[AGENT] Creating TUNEPS agent with LLM and tools, streaming={streaming}")
    
    llm = ChatOpenAI(
        model=LLM_MODEL,
        api_key=OPENAI_API_KEY,
        temperature=0,
        streaming=streaming,
    )
    
    # RAG tools for tender search
    tools = [search_tenders_tool, get_tender_details_tool]
    log.info(f"[AGENT] Tools loaded: {[t.name for t in tools]}")
    
    agent = create_agent(
        model=llm,
        tools=tools,
        system_prompt=TunepsPrompts.system_prompt(),
    )
    
    return agent


def run_agent(agent, messages: List[BaseMessage]) -> Dict[str, Any]:
    """
    Run the agent with the full conversation history.
    
    Args:
        agent: The LangChain agent
        messages: List of conversation messages
        
    Returns:
        Agent result including updated messages
    """
    log.info(f"[AGENT] Running agent with {len(messages)} messages")
    result = agent.invoke({"messages": messages})
    log.info("[AGENT] Agent execution completed")
    return result


async def run_agent_stream(agent, messages: List[BaseMessage]):
    """
    Run the agent with streaming responses.
    
    Args:
        agent: The LangChain agent
        messages: List of conversation messages
        
    Yields:
        Streaming response chunks
    """
    log.info(f"[AGENT] Starting streaming agent with {len(messages)} messages")
    
    async for event in agent.astream_events(
        {"messages": messages},
        version="v2"
    ):
        kind = event.get("event")
        
        if kind == "on_chat_model_stream":
            content = event.get("data", {}).get("chunk", {})
            if hasattr(content, "content") and content.content:
                yield {"type": "token", "content": content.content}
        
        elif kind == "on_tool_start":
            tool_name = event.get("name", "unknown")
            yield {"type": "tool_start", "tool": tool_name}
        
        elif kind == "on_tool_end":
            tool_name = event.get("name", "unknown")
            yield {"type": "tool_end", "tool": tool_name}
    
    log.info("[AGENT] Streaming completed")


def get_chat_history(conversation_id: str) -> SQLChatMessageHistory:
    """
    Get or create chat history for a conversation from database.
    
    Args:
        conversation_id: Unique conversation identifier
        
    Returns:
        SQLChatMessageHistory instance
    """
    return SQLChatMessageHistory(
        session_id=conversation_id,
        connection=engine,
        table_name=CHAT_HISTORY_TABLE
    )


async def chat_with_tuneps(
    conversation_id: str,
    user_message: str,
    streaming: bool = False
) -> Dict[str, Any]:
    """
    Main chat function for TUNEPS agent.
    
    Args:
        conversation_id: Unique conversation identifier
        user_message: User's message/query
        streaming: Whether to enable streaming
        
    Returns:
        Agent response with conversation metadata
    """
    log.info(f"[AGENT] Chat request: conversation={conversation_id}, streaming={streaming}")
    
    try:
        # Get/create chat history
        chat_history = get_chat_history(conversation_id)
        
        # Build messages
        messages = chat_history.messages.copy()
        messages.append({"role": "user", "content": user_message})
        
        # Create and run agent
        agent = create_tuneps_agent(streaming=streaming)
        result = run_agent(agent, messages)
        
        # Extract response
        response_messages = result.get("messages", [])
        if response_messages:
            last_message = response_messages[-1]
            response_content = last_message.content if hasattr(last_message, 'content') else str(last_message)
        else:
            response_content = "Je n'ai pas pu traiter votre demande."
        
        # Save to history
        chat_history.add_user_message(user_message)
        chat_history.add_ai_message(response_content)
        
        log.info(f"[AGENT] Chat completed for conversation: {conversation_id}")
        
        return {
            "response": response_content,
            "conversation_id": conversation_id,
        }
        
    except Exception as e:
        log.exception(f"[AGENT] Chat failed: {e}")
        return {
            "error": str(e),
            "conversation_id": conversation_id,
        }
