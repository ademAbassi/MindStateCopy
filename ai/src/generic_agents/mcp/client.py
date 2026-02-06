# ai/src/generic_agents/mcp/client.py
import os
import sys
import asyncio
from typing import List, Optional
from langchain_mcp_adapters.tools import load_mcp_tools
from langchain_core.tools import BaseTool
from sqlalchemy.orm import Session

from ai.src.generic_agents.services.token_service import TokenService


async def get_integration_tools(
    user_id: str,
    db: Session,
    providers: Optional[List[str]] = None,
    keycloak_token: Optional[str] = None
) -> List[BaseTool]:
    """
    Connect to MCP servers and load tools for specified providers.
    
    Args:
        user_id: Keycloak user ID (for token retrieval)
        db: Database session
        providers: List of provider names (default: all authorized providers)
        keycloak_token: Keycloak access token (for token exchange with Microsoft)
        
    Returns:
        List of LangChain BaseTool instances
    """
    from ai.src.generic_agents.services.keycloak_exchange import exchange_token_for_azure
    
    token_service = TokenService(db)
    
    # If no providers specified, get all authorized providers
    if not providers:
        providers = token_service.get_authorized_providers(user_id)
    
    all_tools = []
    
    for provider in providers:
        try:
            if provider == 'microsoft':
                # Use Keycloak Token Exchange for Microsoft (stateless)
                if keycloak_token:
                    print(f"[MCP_CLIENT] Using Keycloak Token Exchange for Microsoft")
                    token_response = await exchange_token_for_azure(keycloak_token)
                    azure_access_token = token_response.get('access_token')
                    
                    if not azure_access_token:
                        print(f"[MCP_CLIENT] Token exchange failed - no access_token returned")
                        continue
                    
                    tools = await _load_onedrive_tools(azure_access_token)
                    all_tools.extend(tools)
                else:
                    # Fallback: Try database token (backward compatibility)
                    print(f"[MCP_CLIENT] WARNING: No keycloak_token provided, falling back to DB token")
                    token_data = token_service.get_user_token(user_id, provider, auto_refresh=True)
                    
                    if not token_data:
                        print(f"[MCP_CLIENT] No token found for user {user_id} and provider {provider}")
                        continue
                    
                    tools = await _load_onedrive_tools(token_data['access_token'])
                    all_tools.extend(tools)
            # Add more providers here (slack, teams, etc.)
            else:
                print(f"Unsupported provider: {provider}")
        except Exception as e:
            print(f"Error loading tools for {provider}: {e}")
            import traceback
            traceback.print_exc()
    
    return all_tools


async def _load_onedrive_tools(access_token: str) -> List[BaseTool]:
    """
    Load OneDrive tools from the MCP server.
    
    Args:
        access_token: User's Microsoft access token
        
    Returns:
        List of OneDrive tools
    """
    # Path to the OneDrive MCP server
    server_path = os.path.join(os.path.dirname(__file__), "onedrive_server.py")
    
    # Command to run the server with access token in environment
    command = [sys.executable, "-u", server_path]
    
    # Connection configuration
    connection = {
        "transport": "stdio",
        "command": command[0],
        "args": command[1:],
        "env": {
            # Pass the access token to the server via environment
            "ONEDRIVE_ACCESS_TOKEN": access_token
        }
    }
    
    # Load tools from MCP server
    tools = await load_mcp_tools(session=None, connection=connection)
    return tools


async def check_provider_authorization(
    user_id: str,
    provider: str,
    db: Session
) -> bool:
    """
    Check if user has authorized a specific provider.
    
    Args:
        user_id: Keycloak user ID
        provider: Provider name
        db: Database session
        
    Returns:
        True if authorized, False otherwise
    """
    token_service = TokenService(db)
    return token_service.check_authorization(user_id, provider)


if __name__ == "__main__":
    # Quick test to verify tool discovery
    # Note: This requires a valid user_id and db session
    from ai.src.data.database import get_db
    
    async def test():
        db = next(get_db())
        # Replace with actual user ID from your Keycloak
        test_user_id = "test-user-id"
        
        tools = await get_integration_tools(test_user_id, db, providers=['microsoft'])
        print(f"Discovered {len(tools)} tools for user {test_user_id}")
        for tool in tools:
            print(f" - {tool.name}: {tool.description}")
    
    # Uncomment to test:
    # asyncio.run(test())
