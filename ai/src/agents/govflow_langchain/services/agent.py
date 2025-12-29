"""
GovFlow LangChain Agent - Main Agent Service

This is the core LangChain agent that autonomously selects and executes tools.
"""
from typing import Optional
from langchain_openai import ChatOpenAI
from langchain.agents import create_agent
from langchain_core.messages import HumanMessage, AIMessage
from langchain_community.chat_message_histories import SQLChatMessageHistory

# Import configuration
from ai.src.agents.govflow_langchain.config import settings
from ai.src.agents.govflow_langchain.prompt import GOVFLOW_SYSTEM_PROMPT

# Import all tools
from ai.src.agents.govflow_langchain.tools.classification_tool import classification_tool
from ai.src.agents.govflow_langchain.tools.summary_tool import summary_tool
from ai.src.agents.govflow_langchain.tools.company_search_tool import company_search_tool
from ai.src.agents.govflow_langchain.tools.tax_control_tool import tax_control_tool
from ai.src.agents.govflow_langchain.tools.general_qa_tool import general_qa_tool

# Import database
from ai.src.data.db import engine


def create_govflow_langchain_agent():
    """
    Create the GovFlow LangChain agent with all tools.
    
    Returns:
        Configured LangChain agent ready to process requests
    """
    print(f"[AGENT] Initializing GovFlow LangChain agent with model: {settings.model_name}")
    
    # Initialize ChatOpenAI (replaces direct HTTP requests)
    llm = ChatOpenAI(
        model=settings.model_name,
        api_key=settings.OPENAI_API_KEY_GOVFLOW,
        temperature=settings.AGENT_TEMPERATURE
    )
    
    # Collect all tools
    tools = []
    
    if settings.ENABLE_CLASSIFICATION_TOOL:
        tools.append(classification_tool)
        print("[AGENT]  classification_tool enabled")
    
    if settings.ENABLE_SUMMARY_TOOL:
        tools.append(summary_tool)
        print("[AGENT]  summary_tool enabled")
    
    if settings.ENABLE_COMPANY_SEARCH_TOOL:
        tools.append(company_search_tool)
        print("[AGENT]  company_search_tool enabled")
    
    if settings.ENABLE_TAX_CONTROL_TOOL:
        tools.append(tax_control_tool)
        print("[AGENT]  tax_control_tool enabled")
    
    if settings.ENABLE_GENERAL_QA_TOOL:
        tools.append(general_qa_tool)
        print("[AGENT]  general_qa_tool enabled")
    
    print(f"[AGENT] Total tools enabled: {len(tools)}")
    
    # Create agent with system prompt
    # create_agent returns an executor directly
    agent_executor = create_agent(
        model=llm,
        tools=tools,
        system_prompt=GOVFLOW_SYSTEM_PROMPT
    )
    
    print("[AGENT] Agent created successfully")
    
    return agent_executor




def run_govflow_agent(
    agent_executor,
    session_id: str,
    user_query: str,
    document_text: Optional[str] = None,
    document_id: Optional[int] = None,
    file_path: Optional[str] = None,
    user_id: Optional[str] = None
):
    """
    Execute the GovFlow agent with conversation history.
    
    Args:
        agent_executor: The LangChain agent executor (returned by create_agent)
        session_id: Session ID for chat history
        user_query: User's question/request
        document_text: Optional document content
        document_id: Optional document ID (for tax control)
        file_path: Optional file path (for tax control)
        user_id: Optional user ID
    
    Returns:
        dict with 'result' and 'raw' (if applicable)
    """
    print(f"[AGENT RUN] Session: {session_id}, Query: {user_query[:100]}...")
    
    # Get chat history from database
    chat_history = SQLChatMessageHistory(
        session_id=session_id,
        connection=engine,
        table_name=settings.CHAT_HISTORY_TABLE
    )
    
    # Build message list with WINDOW LIMIT to prevent exponential cost growth
    # Keep only the last N messages to:
    # 1. Reduce token costs (costs = messages × tokens_per_message)
    # 2. Faster response times
    # 3. Stay within model context limits
    HISTORY_WINDOW = 10  # Keep last 10 messages (5 exchanges)
    all_previous_messages = chat_history.messages
    
    if len(all_previous_messages) > HISTORY_WINDOW:
        print(f"[AGENT RUN] History has {len(all_previous_messages)} messages, keeping last {HISTORY_WINDOW}")
        previous_messages = all_previous_messages[-HISTORY_WINDOW:]
    else:
        previous_messages = all_previous_messages
    
    # Construct current user message
    # If document is provided, include it in the message
    if document_text:
        message_content = f"Document Content:\n{document_text}\n\nUser Question: {user_query}"
    else:
        message_content = user_query
    
    current_user_message = HumanMessage(content=message_content)
    
    # Combine all messages
    all_messages = previous_messages + [current_user_message]
    
    # Execute agent
    print(f"[AGENT RUN] Invoking agent with {len(all_messages)} messages in history")
    
    try:
        result = agent_executor.invoke({"messages": all_messages})
        
        # Extract final output
        if isinstance(result, dict):
            output = result.get("output") or result.get("messages", [])[-1].content if result.get("messages") else ""
        else:
            output = str(result)
        
        print(f"[AGENT RUN] Agent responded: {output[:200]}...")
        
        # Save to history
        chat_history.add_user_message(user_query)
        chat_history.add_ai_message(output)
        
        return {
            "result": output,
            "raw": result if isinstance(result, dict) else None
        }
    
    except Exception as e:
        print(f"[AGENT RUN] Error: {str(e)}")
        import traceback
        traceback.print_exc()
        
        error_message = f"An error occurred while processing your request: {str(e)}"
        
        # Still save to history
        chat_history.add_user_message(user_query)
        chat_history.add_ai_message(error_message)
        
        return {
            "result": error_message,
            "raw": {"status": "error", "message": str(e)}
        }


def get_chat_history(session_id: str, user_id: Optional[str] = None) -> SQLChatMessageHistory:
    """
    Get or create chat history for a session.
    
    Args:
        session_id: Session identifier
        user_id: Optional user identifier
    
    Returns:
        SQLChatMessageHistory instance
    """
    # Note: For basic version, we use standard SQLChatMessageHistory
    # For custom fields (user_id, created_at), would need CustomChatHistory like original govflow
    return SQLChatMessageHistory(
        session_id=session_id,
        connection=engine,
        table_name=settings.CHAT_HISTORY_TABLE
    )
