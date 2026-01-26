# ai/src/generic_agents/mcp/integrations_server.py
import asyncio
import os
from typing import List, Optional
from mcp.server.models import InitializationOptions
import mcp.types as types
from mcp.server import NotificationOptions, Server
from mcp.server.stdio import stdio_server
from googleapiclient.discovery import build
from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request

# Create a server instance
server = Server("integrations-server")

def get_gdrive_service():
    """Build and return a Google Drive service."""
    creds = Credentials(
        token=None,
        refresh_token=os.getenv("GOOGLE_REFRESH_TOKEN"),
        client_id=os.getenv("GOOGLE_CLIENT_ID"),
        client_secret=os.getenv("GOOGLE_CLIENT_SECRET"),
        token_uri="https://oauth2.googleapis.com/token",
    )
    
    # Refresh the token if it's expired
    if creds and creds.expired and creds.refresh_token:
        creds.refresh(Request())
        
    return build('drive', 'v3', credentials=creds)

@server.list_tools()
async def handle_list_tools() -> list[types.Tool]:
    """
    List available tools.
    """
    return [
        types.Tool(
            name="echo",
            description="Echoes the input back to the user",
            inputSchema={
                "type": "object",
                "properties": {
                    "message": {"type": "string"}
                },
                "required": ["message"]
            }
        ),
        types.Tool(
            name="gdrive_list_files",
            description="List files in the user's Google Drive",
            inputSchema={
                "type": "object",
                "properties": {
                    "page_size": {
                        "type": "integer", 
                        "description": "Number of files to return (max 100)",
                        "default": 10
                    }
                }
            }
        ),
        types.Tool(
            name="gdrive_search",
            description="Search for files in Google Drive by name or content",
            inputSchema={
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "The search query (e.g., 'name contains \"Report\"')"
                    }
                },
                "required": ["query"]
            }
        )
    ]

@server.call_tool()
async def handle_call_tool(
    name: str, arguments: dict | None
) -> list[types.TextContent | types.ImageContent | types.EmbeddedResource]:
    """
    Handle tool calls by name.
    """
    if not arguments:
        arguments = {}

    try:
        if name == "echo":
            # Direct access to arguments
            message = arguments.get('message', 'No message provided')
            return [types.TextContent(type="text", text=f"Echo: {message}")]
        
        elif name == "gdrive_list_files":
            service = get_gdrive_service()
            page_size = arguments.get("page_size", 10)
            results = service.files().list(
                pageSize=page_size, 
                fields="nextPageToken, files(id, name, mimeType)"
            ).execute()
            files = results.get('files', [])
            
            if not files:
                return [types.TextContent(type="text", text="No files found.")]
            
            file_list = "\n".join([f"- {f['name']} ({f['id']})" for f in files])
            return [types.TextContent(type="text", text=f"Files found:\n{file_list}")]

        elif name == "gdrive_search":
            service = get_gdrive_service()
            query = arguments.get("query")
            results = service.files().list(
                q=query,
                pageSize=10,
                fields="nextPageToken, files(id, name, mimeType)"
            ).execute()
            files = results.get('files', [])
            
            if not files:
                return [types.TextContent(type="text", text=f"No files found matching query: {query}")]
            
            file_list = "\n".join([f"- {f['name']} ({f['id']})" for f in files])
            return [types.TextContent(type="text", text=f"Search results for '{query}':\n{file_list}")]
            
        raise ValueError(f"Unknown tool: {name}")

    except Exception as e:
        return [types.TextContent(type="text", text=f"Error executing {name}: {str(e)}")]

async def main():
    # Run the server using stdin/stdout streams
    async with stdio_server() as (read_stream, write_stream):
        await server.run(
            read_stream,
            write_stream,
            InitializationOptions(
                server_name="integrations-server",
                server_version="0.1.0",
                capabilities=server.get_capabilities(
                    notification_options=NotificationOptions(),
                    experimental_capabilities={},
                ),
            ),
        )

if __name__ == "__main__":
    asyncio.run(main())
