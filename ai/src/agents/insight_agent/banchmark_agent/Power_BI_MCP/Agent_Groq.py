"""
Power BI Agent using LangChain (Groq) and Power BI MCP Server

This agent connects to the Power BI MCP server and provides tools for
Power BI modeling operations through a conversational interface, using Groq's LLM.

Requirements:
    pip install langchain langchain-groq langchain-mcp-adapters python-dotenv mcp

Usage:
    python Agent_Groq.py
"""

import asyncio
import os
from dotenv import load_dotenv
from langchain.agents import create_agent 
from langchain_groq import ChatGroq
from langchain_core.messages import HumanMessage
from langchain_mcp_adapters.tools import load_mcp_tools
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

# Load environment variables
load_dotenv()

# Define the server parameters for Power BI MCP
SERVER_PARAMS = StdioServerParameters(
    command="C:\\Users\\Wassim ATTIA\\Downloads\\analysis-services.powerbi-modeling-mcp-0.1.8@win32-x64\\extension\\server\\powerbi-modeling-mcp.exe",
    args=["--start"], 
    env={}
)

async def main():
    """
    Main function to initialize and run the Power BI agent with Groq.
    """
    # 1. Initialize Model
    # Get the API key from environment variables
    api_key = os.getenv("GROQ_API_KEY")
    
    if not api_key:
        print("Warning: GROQ_API_KEY not found in environment variables.")
        print("Please set your Groq API key in the .env file.")
        return

    # Initialize the LLM with Groq (Llama 3.1 70B)
    llm = ChatGroq(
        model="llama-3.3-70b-versatile",
        temperature=0,
        max_tokens=None,
        timeout=None,
        max_retries=2,
        api_key=api_key
    )

    # 2. Connect to MCP Server and load tools
    print("Connecting to Power BI MCP server...")
    try:
        async with stdio_client(SERVER_PARAMS) as (read, write):
            async with ClientSession(read, write) as session:
                await session.initialize()
                
                # Load tools from the Power BI MCP server
                print("Loading Power BI MCP tools...")
                all_mcp_tools = await load_mcp_tools(session)
                
                # MAXIMUM COST OPTIMIZATION: Only 2 essential tools
                # MCP tool schemas are VERY large - each tool adds ~4000 tokens!
                core_tools = [
                    "connection_operations",     # CRITICAL: Connect to Power BI Desktop
                    "batch_table_operations",    # Tables: List, rename, create, delete
                    # "database_operations",     # REMOVED to save ~4000 tokens
                ]
                
                # Optional: Add specialized tools for complex operations
                # Uncomment these ONLY if you need advanced features:
                specialized_tools = [
                    # "batch_column_operations",   # Batch column operations
                    # "measure_operations",        # Measure management
                    # "dax_query_operations",      # DAX queries
                ]
                
                essential_tools = core_tools + specialized_tools
                
                # Filter tools intelligently
                mcp_tools = [t for t in all_mcp_tools if t.name in essential_tools]
                
                print(f"Successfully loaded {len(all_mcp_tools)} tools. Filtered to {len(mcp_tools)} Essential Tools (MAXIMUM Cost Optimization):")
                for tool in mcp_tools:
                    print(f"  - {tool.name}")
                print("\n💡 Cost Optimization: Using ONLY 2 tools to minimize token usage (~8000 tokens saved).")
                
                # Bind tools to the model - FORCE tool usage (required means model MUST use a tool)
                llm_with_tools = llm.bind_tools(mcp_tools, tool_choice="required")
                
                # 3. Create the agent with Power BI tools
                print("\nCreating Power BI agent (Groq Powered)...")
                agent = create_agent(
                    model=llm_with_tools,
                    tools=mcp_tools,
                    system_prompt="""You are a Power BI assistant. ALWAYS use tools to answer.

For "connect to X desktop file":
Call connection_operations with: {"request": {"operation": "Connect", "connectionType": "PowerBIDesktop", "connectionName": "X"}}

The connectionName is the filename the user provides. Do NOT ask for connection strings or data sources.
"""
                )
                
                print("Power BI agent initialized successfully!")
                print("\n" + "="*60)
                print("Power BI Agent Ready (Groq) - Type your questions or commands")
                print("Type 'exit' or 'quit' to stop the agent")
                print("="*60 + "\n")
                
                # Token tracking
                total_input_tokens = 0
                total_output_tokens = 0
                total_cost = 0.0
                request_count = 0
                
                # Groq Llama 3.3 70B pricing (per 1M tokens)
                INPUT_PRICE_PER_1M = 0.59   # $0.59 per 1M input tokens
                OUTPUT_PRICE_PER_1M = 0.79  # $0.79 per 1M output tokens
                
                # 4. Interactive loop for user queries
                while True:
                    try:
                        user_input = input("\nYou: ").strip()
                        
                        if not user_input:
                            continue
                            
                        if user_input.lower() in ['exit', 'quit', 'q']:
                            print("Shutting down Power BI agent. Goodbye!")
                            break
                        
                        # INTERCEPT connection commands and force tool usage
                        if "connect" in user_input.lower():
                            # Extract filename from user input - match various patterns
                            import re
                            # Remove common words and extract the model name
                            cleaned = user_input.lower()
                            cleaned = re.sub(r'\b(connect|to|the|a|power\s*bi|desktop|file|model)\b', '', cleaned)
                            filename = cleaned.strip()
                            
                            if filename:
                                print(f"[Connecting to: '{filename}']")
                                # Force the model to understand this is a connection request
                                user_input = f"Use connection_operations tool to connect to PowerBIDesktop with connectionName='{filename}'. Then list tables."
                        
                        # Invoke the agent with the user's message (using ainvoke for async tools)
                        print("\nAgent: ", end="", flush=True)
                        import sys
                        import time
                        start_time = time.time()
                        
                        try:
                            # Add timeout of 60 seconds
                            response = await asyncio.wait_for(
                                agent.ainvoke({"messages": [HumanMessage(content=user_input)]}),
                                timeout=60.0
                            )
                        except asyncio.TimeoutError:
                            print(f"\n\n⏱️ Request timed out (60 seconds). The MCP server may be busy.")
                            print("Try again or check if Power BI Desktop is responsive.")
                            continue
                        
                        elapsed = time.time() - start_time
                        
                        # Extract and print the agent's response
                        if "messages" in response:
                            last_message = response["messages"][-1]
                            print(last_message.content)
                        else:
                            print(response)
                        
                        # Extract token usage from response
                        request_count += 1
                        input_tokens = 0
                        output_tokens = 0
                        
                        # Try to extract token usage from response metadata
                        if "messages" in response:
                            for msg in response["messages"]:
                                if hasattr(msg, 'response_metadata'):
                                    usage = msg.response_metadata.get('token_usage', {})
                                    input_tokens += usage.get('prompt_tokens', 0)
                                    output_tokens += usage.get('completion_tokens', 0)
                        
                        # Calculate costs
                        request_input_cost = (input_tokens / 1_000_000) * INPUT_PRICE_PER_1M
                        request_output_cost = (output_tokens / 1_000_000) * OUTPUT_PRICE_PER_1M
                        request_cost = request_input_cost + request_output_cost
                        
                        # Update totals
                        total_input_tokens += input_tokens
                        total_output_tokens += output_tokens
                        total_cost += request_cost
                        
                        # Display token usage
                        if input_tokens > 0 or output_tokens > 0:
                            print(f"\n{'─'*60}")
                            print(f"📊 Token Usage (Request #{request_count}):")
                            print(f"   Input: {input_tokens:,} tokens (${request_input_cost:.4f})")
                            print(f"   Output: {output_tokens:,} tokens (${request_output_cost:.4f})")
                            print(f"   Total: {input_tokens + output_tokens:,} tokens (${request_cost:.4f})")
                            print(f"   ⏱️ Response time: {elapsed:.1f}s")
                            print(f"\n💰 Session Total: {total_input_tokens + total_output_tokens:,} tokens (${total_cost:.4f})")
                            print(f"{'─'*60}")
                            
                    except KeyboardInterrupt:
                        print("\n\nInterrupted by user. Shutting down...")
                        break
                    except Exception as e:
                        print(f"\nError processing request: {str(e)}")
                        print("Please try again or type 'exit' to quit.")
                        
    except Exception as e:
        print(f"Error connecting to Power BI MCP server: {str(e)}")
        print("\nPlease ensure:")
        print("1. The Power BI MCP server executable path is correct")
        print("2. The Power BI MCP server is properly installed")
        print("3. You have the necessary permissions to run the server")

if __name__ == "__main__":
    """
    Entry point for the Power BI agent.
    """
    print("Starting Power BI Agent with LangChain (Groq) and MCP...")
    asyncio.run(main())
