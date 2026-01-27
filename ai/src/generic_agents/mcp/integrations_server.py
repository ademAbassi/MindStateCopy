# ai/src/generic_agents/mcp/integrations_server.py
import asyncio
import os
from typing import List, Optional
from mcp.server.models import InitializationOptions
import mcp.types as types
from mcp.server import NotificationOptions, Server
from mcp.server.stdio import stdio_server
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload, MediaIoBaseDownload
from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request
from dotenv import load_dotenv
import io

# Load environment variables
ENV_PATHS = [
    os.path.join(os.path.dirname(__file__), "../../../.env"),  # app/ai/.env
    os.path.join(os.path.dirname(__file__), "../../../../infra/dev/envs/.env.ai"),  # root/infra/dev/envs/.env.ai
]

for path in ENV_PATHS:
    if os.path.exists(path):
        load_dotenv(path)
        break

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
        ),
        types.Tool(
            name="gdrive_get_file_content",
            description="Get the content of a file from Google Drive",
            inputSchema={
                "type": "object",
                "properties": {
                    "file_id": {
                        "type": "string",
                        "description": "The ID of the file to read"
                    }
                },
                "required": ["file_id"]
            }
        ),
        types.Tool(
            name="gdrive_upload_file",
            description="Upload a simple text file to Google Drive",
            inputSchema={
                "type": "object",
                "properties": {
                    "name": {
                        "type": "string",
                        "description": "Name of the file to create"
                    },
                    "content": {
                        "type": "string",
                        "description": "Text content of the file"
                    },
                    "parent_id": {
                        "type": "string",
                        "description": "Optional parent folder ID"
                    }
                },
                "required": ["name", "content"]
            }
        ),
        types.Tool(
            name="gdrive_create_folder",
            description="Create a new folder in Google Drive",
            inputSchema={
                "type": "object",
                "properties": {
                    "name": {
                        "type": "string",
                        "description": "Name of the folder"
                    },
                    "parent_id": {
                        "type": "string",
                        "description": "Optional parent folder ID"
                    }
                },
                "required": ["name"]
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

        elif name == "gdrive_get_file_content":
            service = get_gdrive_service()
            file_id = arguments.get("file_id")
            
            # Get file metadata to check mimeType
            file_metadata = service.files().get(fileId=file_id).execute()
            mime_type = file_metadata.get('mimeType', '')
            
            if 'google-apps' in mime_type:
                # Export Google Docs/Sheets etc.
                if 'document' in mime_type:
                    export_mime = 'text/plain'
                elif 'spreadsheet' in mime_type:
                    export_mime = 'text/csv'
                else:
                    export_mime = 'text/plain'
                    
                request = service.files().export_media(fileId=file_id, mimeType=export_mime)
            else:
                # Download binary/text files
                request = service.files().get_media(fileId=file_id)
                
            fh = io.BytesIO()
            downloader = MediaIoBaseDownload(fh, request)
            done = False
            while done is False:
                status, done = downloader.next_chunk()
                
            content = fh.getvalue().decode('utf-8', errors='replace')
            return [types.TextContent(type="text", text=f"Content of {file_metadata['name']}:\n\n{content}")]

        elif name == "gdrive_upload_file":
            service = get_gdrive_service()
            name = arguments.get("name")
            content = arguments.get("content")
            parent_id = arguments.get("parent_id")
            
            file_metadata = {'name': name}
            if parent_id:
                file_metadata['parents'] = [parent_id]
                
            fh = io.BytesIO(content.encode('utf-8'))
            media = MediaFileUpload(
                '', 
                mimetype='text/plain', 
                resumable=True
            )
            # MediaFileUpload normally takes a filepath, but we can override its media_body
            # Actually, MediaIoBaseUpload is better for stream/bytes
            from googleapiclient.http import MediaIoBaseUpload
            media = MediaIoBaseUpload(fh, mimetype='text/plain', resumable=True)
            
            file = service.files().create(
                body=file_metadata,
                media_body=media,
                fields='id'
            ).execute()
            
            return [types.TextContent(type="text", text=f"File uploaded successfully. ID: {file.get('id')}")]

        elif name == "gdrive_create_folder":
            service = get_gdrive_service()
            name = arguments.get("name")
            parent_id = arguments.get("parent_id")
            
            file_metadata = {
                'name': name,
                'mimeType': 'application/vnd.google-apps.folder'
            }
            if parent_id:
                file_metadata['parents'] = [parent_id]
                
            file = service.files().create(body=file_metadata, fields='id').execute()
            return [types.TextContent(type="text", text=f"Folder created successfully. ID: {file.get('id')}")]
            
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
