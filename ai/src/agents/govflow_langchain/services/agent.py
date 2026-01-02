"""
GovFlow LangChain Agent - Main Agent Service

This is the core LangChain agent that autonomously selects and executes tools.
"""
from typing import Optional
from langchain_openai import ChatOpenAI
from langchain.agents import create_agent
from langchain_core.messages import HumanMessage, AIMessage, ToolMessage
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
    
    # NEW: Smart all-in-one fiscal document tool
    if settings.ENABLE_FISCAL_DOCUMENT_TOOL:
        from ai.src.agents.govflow_langchain.tools.process_fiscal_document_tool import fiscal_document_tool
        tools.append(fiscal_document_tool)
        print("[AGENT] ✓ fiscal_document_tool enabled (smart all-in-one)")
    
    if settings.ENABLE_GENERAL_QA_TOOL:
        tools.append(general_qa_tool)
        print("[AGENT] ✓ general_qa_tool enabled")
    
    print(f"[AGENT] Total tools enabled: {len(tools)}")
    
    # Create agent with system prompt (modern graph agent)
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
    """
    print(f"[AGENT RUN] Session: {session_id}, Query: {user_query[:100]}...")
    
    # Get chat history from database
    chat_history = SQLChatMessageHistory(
        session_id=session_id,
        connection=engine,
        table_name=settings.CHAT_HISTORY_TABLE
    )
    
    # Build message list - LIMIT to last 10 messages to avoid token limit

    MAX_HISTORY_MESSAGES = 10
    previous_messages = chat_history.messages
    if len(previous_messages) > MAX_HISTORY_MESSAGES:
        print(f"[AGENT RUN] Trimming history from {len(previous_messages)} to last {MAX_HISTORY_MESSAGES} messages")
        previous_messages = previous_messages[-MAX_HISTORY_MESSAGES:]
    
    # Construct current user message
    if document_text:
        doc_metadata = ""
        if file_path:
            doc_metadata = f"\n\n[METADATA]\nFILE_PATH: {file_path}\n[/METADATA]"
        
        message_content = f"Document Content:\n{document_text}{doc_metadata}\n\nUser Question: {user_query}"
    else:
        message_content = user_query
    
    current_user_message = HumanMessage(content=message_content)
    all_messages = previous_messages + [current_user_message]
    
    print(f"[AGENT RUN] Invoking agent with {len(all_messages)} messages in history")
    
    try:
        result = agent_executor.invoke({"messages": all_messages})
        
        # Extract final output
        output = ""
        final_raw = None
        
        if isinstance(result, dict):
            messages = result.get("messages", [])
            if messages:
                output = messages[-1].content
                
                # EXTRACT RAW DATA FROM TOOL MESSAGES
                # Scan backwards for the last successful ToolMessage
                import json
                tool_llm_message = None  # Store the LLM-generated message
                for msg in reversed(messages):
                    if isinstance(msg, ToolMessage):
                        try:
                            # Try to parse content
                            data = json.loads(msg.content)
                            
                            # Check if this is our fiscal tool output
                            # It should have tax_control or specific keys
                            if isinstance(data, dict):
                                if "tax_control" in data or "global_file" in data:
                                    # Found it!
                                    # First, capture the LLM message from root level
                                    tool_llm_message = data.get("message")
                                    
                                    if "tax_control" in data and isinstance(data["tax_control"], dict):
                                        # Use the inner tax_control dict if it's the rich one
                                        if data["tax_control"].get("executed"):
                                            final_raw = data["tax_control"]
                                            # Add the LLM message to final_raw for later use
                                            if tool_llm_message:
                                                final_raw["message"] = tool_llm_message
                                        else:
                                            final_raw = data
                                    else:
                                        final_raw = data
                                    break
                        except json.JSONDecodeError:
                            continue
        else:
            output = str(result)
        
        print(f"[AGENT RUN] Agent responded: {output[:200]}...")
        
        # Save to history
        chat_history.add_user_message(user_query)
        chat_history.add_ai_message(output)
        
        # For tax control tasks, use the tool's 'message' field directly
        # instead of the agent's reformulated response
        final_output = output
        if final_raw and isinstance(final_raw, dict):
            # Get the LLM message from final_raw (added during extraction)
            tool_message = final_raw.get("message")
            if tool_message and final_raw.get("executed"):
                # This is a tax control result - use the tool's LLM-generated message directly
                # This preserves the correct language and fraud header from our prompt
                print(f"[AGENT RUN] Using tool's direct message instead of agent reformulation")
                final_output = tool_message
            
            # Clean up final_raw: remove 'executed' and 'message' as user requested
            final_raw.pop("executed", None)
            final_raw.pop("message", None)
        
        return {
            "result": final_output,
            "raw": final_raw or (result if isinstance(result, dict) else None)
        }
    
    except Exception as e:
        print(f"[AGENT RUN] Error: {str(e)}")
        import traceback
        traceback.print_exc()
        
        error_message = f"An error occurred while processing your request: {str(e)}"
        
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
