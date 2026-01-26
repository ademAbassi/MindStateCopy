# ai/src/generic_agents/mcp/client.py
import os
import sys
import asyncio
from typing import List
from langchain_mcp_adapters.tools import load_mcp_tools
from langchain_core.tools import BaseTool

def get_integration_tools() -> List[BaseTool]:
    """
    Connect to the local integrations_server via stdio and load its tools.
    """
    # Path to the integrations_server.py
    server_path = os.path.join(os.path.dirname(__file__), "integrations_server.py")
    
    # Define the command to run the server
    # We use the same python interpreter
    # -u for unbuffered I/O is critical for stdio communication
    command = [sys.executable, "-u", server_path]
    
    try:
        # load_mcp_tools expects a 'connection' dict with transport config
        # The connection dict should contain: transport, command, and args
        connection = {
            "transport": "stdio",
            "command": command[0],
            "args": command[1:]
        }
        
        # Pass session=None to create a new session from the connection
        # load_mcp_tools is async, so we need to run it in an event loop
        tools = asyncio.run(load_mcp_tools(session=None, connection=connection))
        return tools
    except Exception as e:
        print(f"Error loading MCP tools: {e}")
        import traceback
        traceback.print_exc()
        return []

if __name__ == "__main__":
    # Quick test to verify tool discovery
    tools = get_integration_tools()
    print(f"Discovered {len(tools)} tools.")
    for tool in tools:
        print(f" - {tool.name}: {tool.description}")
