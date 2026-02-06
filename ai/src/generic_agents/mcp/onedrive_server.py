# ai/src/generic_agents/mcp/onedrive_server.py
import asyncio
import os
import sys
from typing import List, Optional, Dict
from mcp.server.models import InitializationOptions
import mcp.types as types
from mcp.server import NotificationOptions, Server
from mcp.server.stdio import stdio_server
import httpx
import io


# Create a server instance
server = Server("onedrive-server")


class OneDriveClient:
    """Client for Microsoft Graph API (OneDrive)."""
    
    def __init__(self, access_token: str):
        self.access_token = access_token
        self.base_url = "https://graph.microsoft.com/v1.0"
        self.headers = {
            'Authorization': f'Bearer {access_token}',
            'Content-Type': 'application/json'
        }
    
    async def list_files(self, page_size: int = 10) -> Dict:
        """List files in user's OneDrive."""
        url = f"{self.base_url}/me/drive/root/children?$top={page_size}"
        
        async with httpx.AsyncClient() as client:
            response = await client.get(url, headers=self.headers, timeout=30)
            response.raise_for_status()
            return response.json()
    
    async def search_files(self, query: str) -> Dict:
        """Search for files in OneDrive."""
        url = f"{self.base_url}/me/drive/root/search(q='{query}')?$top=10"
        
        async with httpx.AsyncClient() as client:
            response = await client.get(url, headers=self.headers, timeout=30)
            response.raise_for_status()
            return response.json()
    
    async def get_file_content(self, file_id: str) -> bytes:
        """Download file content from OneDrive."""
        url = f"{self.base_url}/me/drive/items/{file_id}/content"
        
        async with httpx.AsyncClient() as client:
            response = await client.get(url, headers=self.headers, timeout=60)
            response.raise_for_status()
            return response.content
    
    async def upload_file(self, name: str, content: bytes, parent_id: Optional[str] = None) -> Dict:
        """Upload a file to OneDrive."""
        if parent_id:
            url = f"{self.base_url}/me/drive/items/{parent_id}:/{name}:/content"
        else:
            url = f"{self.base_url}/me/drive/root:/{name}:/content"
        
        headers = {
            'Authorization': f'Bearer {self.access_token}',
            'Content-Type': 'application/octet-stream'
        }
        
        async with httpx.AsyncClient() as client:
            response = await client.put(url, content=content, headers=headers, timeout=60)
            response.raise_for_status()
            return response.json()
    
    async def create_folder(self, name: str, parent_id: Optional[str] = None) -> Dict:
        """Create a folder in OneDrive."""
        if parent_id:
            url = f"{self.base_url}/me/drive/items/{parent_id}/children"
        else:
            url = f"{self.base_url}/me/drive/root/children"
        
        data = {
            "name": name,
            "folder": {},
            "@microsoft.graph.conflictBehavior": "rename"
        }
        
        async with httpx.AsyncClient() as client:
            response = await client.post(url, json=data, headers=self.headers, timeout=30)
            response.raise_for_status()
            return response.json()
    
    # ===== SharePoint Methods =====
    
    async def get_sharepoint_sites(self, search_query: Optional[str] = None) -> Dict:
        """Search for SharePoint sites."""
        if search_query:
            url = f"{self.base_url}/sites?search={search_query}"
        else:
            url = f"{self.base_url}/sites?search=*"
        
        async with httpx.AsyncClient() as client:
            response = await client.get(url, headers=self.headers, timeout=30)
            response.raise_for_status()
            return response.json()
    
    async def get_site_drives(self, site_id: str) -> Dict:
        """Get all drives (document libraries) in a SharePoint site."""
        url = f"{self.base_url}/sites/{site_id}/drives"
        
        async with httpx.AsyncClient() as client:
            response = await client.get(url, headers=self.headers, timeout=30)
            response.raise_for_status()
            return response.json()
    
    async def list_drive_items(self, site_id: str, drive_id: str, folder_path: str = "root") -> Dict:
        """List items in a SharePoint drive (document library)."""
        url = f"{self.base_url}/sites/{site_id}/drives/{drive_id}/{folder_path}/children"
        
        async with httpx.AsyncClient() as client:
            response = await client.get(url, headers=self.headers, timeout=30)
            response.raise_for_status()
            return response.json()


# Global client instance (set by initialize)
_onedrive_client: Optional[OneDriveClient] = None


def get_onedrive_client() -> OneDriveClient:
    """Get the OneDrive client instance."""
    if _onedrive_client is None:
        raise RuntimeError("OneDrive client not initialized. Call server with ACCESS_TOKEN env var.")
    return _onedrive_client


@server.list_tools()
async def handle_list_tools() -> list[types.Tool]:
    """
    List available OneDrive tools.
    """
    return [
        types.Tool(
            name="echo",
            description="Echoes the input back to the user (for testing)",
            inputSchema={
                "type": "object",
                "properties": {
                    "message": {"type": "string"}
                },
                "required": ["message"]
            }
        ),
        types.Tool(
            name="onedrive_list_files",
            description="List files in the user's OneDrive root folder",
            inputSchema={
                "type": "object",
                "properties": {
                    "page_size": {
                        "type": "integer",
                        "description": "Number of files to return (default: 10, max: 100)",
                        "default": 10
                    }
                }
            }
        ),
        types.Tool(
            name="onedrive_search",
            description="Search for files in OneDrive by name or content",
            inputSchema={
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "The search query (e.g., 'report', 'budget.xlsx')"
                    }
                },
                "required": ["query"]
            }
        ),
        types.Tool(
            name="onedrive_get_file_content",
            description="Download and read the content of a file from OneDrive",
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
            name="onedrive_upload_file",
            description="Upload a text file to OneDrive",
            inputSchema={
                "type": "object",
                "properties": {
                    "name": {
                        "type": "string",
                        "description": "Name of the file to create (e.g., 'document.txt')"
                    },
                    "content": {
                        "type": "string",
                        "description": "Text content of the file"
                    },
                    "parent_id": {
                        "type": "string",
                        "description": "Optional parent folder ID (default: root)"
                    }
                },
                "required": ["name", "content"]
            }
        ),
        types.Tool(
            name="onedrive_create_folder",
            description="Create a new folder in OneDrive",
            inputSchema={
                "type": "object",
                "properties": {
                    "name": {
                        "type": "string",
                        "description": "Name of the folder to create"
                    },
                    "parent_id": {
                        "type": "string",
                        "description": "Optional parent folder ID (default: root)"
                    }
                },
                "required": ["name"]
            }
        ),
        # SharePoint Tools
        types.Tool(
            name="sharepoint_get_sites",
            description="Search for SharePoint sites in the organization",
            inputSchema={
                "type": "object",
                "properties": {
                    "search_query": {
                        "type": "string",
                        "description": "Optional search query (e.g., 'Finance', 'HR'). If not provided, returns all sites."
                    }
                }
            }
        ),
        types.Tool(
            name="sharepoint_get_drives",
            description="Get all document libraries (drives) in a SharePoint site",
            inputSchema={
                "type": "object",
                "properties": {
                    "site_id": {
                        "type": "string",
                        "description": "The ID of the SharePoint site"
                    }
                },
                "required": ["site_id"]
            }
        ),
        types.Tool(
            name="sharepoint_list_drive_items",
            description="List documents and folders in a SharePoint document library",
            inputSchema={
                "type": "object",
                "properties": {
                    "site_id": {
                        "type": "string",
                        "description": "The ID of the SharePoint site"
                    },
                    "drive_id": {
                        "type": "string",
                        "description": "The ID of the drive (document library)"
                    },
                    "folder_path": {
                        "type": "string",
                        "description": "Path to folder (default: 'root')",
                        "default": "root"
                    }
                },
                "required": ["site_id", "drive_id"]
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
            message = arguments.get('message', 'No message provided')
            return [types.TextContent(type="text", text=f"Echo: {message}")]
        
        client = get_onedrive_client()
        
        if name == "onedrive_list_files":
            page_size = min(arguments.get("page_size", 10), 100)
            result = await client.list_files(page_size)
            
            files = result.get('value', [])
            if not files:
                return [types.TextContent(type="text", text="No files found in OneDrive.")]
            
            file_list = []
            for f in files:
                file_type = "Folder" if 'folder' in f else "File"
                size = f.get('size', 0)
                file_list.append(f"- [{file_type}] {f['name']} (ID: {f['id']}, Size: {size} bytes)")
            
            return [types.TextContent(type="text", text=f"OneDrive files:\n" + "\n".join(file_list))]

        elif name == "onedrive_search":
            query = arguments.get("query")
            if not query:
                return [types.TextContent(type="text", text="Error: query parameter is required")]
            
            result = await client.search_files(query)
            files = result.get('value', [])
            
            if not files:
                return [types.TextContent(type="text", text=f"No files found matching '{query}'")]
            
            file_list = []
            for f in files:
                file_type = "Folder" if 'folder' in f else "File"
                file_list.append(f"- [{file_type}] {f['name']} (ID: {f['id']})")
            
            return [types.TextContent(type="text", text=f"Search results for '{query}':\n" + "\n".join(file_list))]

        elif name == "onedrive_get_file_content":
            file_id = arguments.get("file_id")
            if not file_id:
                return [types.TextContent(type="text", text="Error: file_id parameter is required")]
            
            content_bytes = await client.get_file_content(file_id)
            
            # Try to decode as text
            try:
                content = content_bytes.decode('utf-8')
                return [types.TextContent(type="text", text=f"File content:\n\n{content}")]
            except UnicodeDecodeError:
                return [types.TextContent(
                    type="text",
                    text=f"File is binary ({len(content_bytes)} bytes). Cannot display as text."
                )]

        elif name == "onedrive_upload_file":
            name_arg = arguments.get("name")
            content = arguments.get("content")
            parent_id = arguments.get("parent_id")
            
            if not name_arg or not content:
                return [types.TextContent(type="text", text="Error: name and content parameters are required")]
            
            content_bytes = content.encode('utf-8')
            result = await client.upload_file(name_arg, content_bytes, parent_id)
            
            return [types.TextContent(
                type="text",
                text=f"File uploaded successfully!\nName: {result['name']}\nID: {result['id']}\nSize: {result['size']} bytes"
            )]

        elif name == "onedrive_create_folder":
            name_arg = arguments.get("name")
            parent_id = arguments.get("parent_id")
            
            if not name_arg:
                return [types.TextContent(type="text", text="Error: name parameter is required")]
            
            result = await client.create_folder(name_arg, parent_id)
            
            return [types.TextContent(
                type="text",
                text=f"Folder created successfully!\nName: {result['name']}\nID: {result['id']}"
            )]
        
        # SharePoint Tools
        elif name == "sharepoint_get_sites":
            search_query = arguments.get("search_query")
            result = await client.get_sharepoint_sites(search_query)
            
            sites = result.get('value', [])
            if not sites:
                return [types.TextContent(type="text", text="No SharePoint sites found.")]
            
            site_list = []
            for site in sites:
                site_list.append(f"- {site.get('displayName', 'Unknown')} (ID: {site['id']})")
            
            return [types.TextContent(type="text", text=f"SharePoint Sites:\n" + "\n".join(site_list))]
        
        elif name == "sharepoint_get_drives":
            site_id = arguments.get("site_id")
            if not site_id:
                return [types.TextContent(type="text", text="Error: site_id parameter is required")]
            
            result = await client.get_site_drives(site_id)
            drives = result.get('value', [])
            
            if not drives:
                return [types.TextContent(type="text", text="No document libraries found in this site.")]
            
            drive_list = []
            for drive in drives:
                drive_list.append(f"- {drive.get('name', 'Unknown')} (ID: {drive['id']})")
            
            return [types.TextContent(type="text", text=f"Document Libraries:\n" + "\n".join(drive_list))]
        
        elif name == "sharepoint_list_drive_items":
            site_id = arguments.get("site_id")
            drive_id = arguments.get("drive_id")
            folder_path = arguments.get("folder_path", "root")
            
            if not site_id or not drive_id:
                return [types.TextContent(type="text", text="Error: site_id and drive_id parameters are required")]
            
            result = await client.list_drive_items(site_id, drive_id, folder_path)
            items = result.get('value', [])
            
            if not items:
                return [types.TextContent(type="text", text="No items found in this location.")]
            
            item_list = []
            for item in items:
                item_type = "Folder" if 'folder' in item else "File"
                size = item.get('size', 0)
                item_list.append(f"- [{item_type}] {item['name']} (ID: {item['id']}, Size: {size} bytes)")
            
            return [types.TextContent(type="text", text=f"Items in {folder_path}:\n" + "\n".join(item_list))]
            
        raise ValueError(f"Unknown tool: {name}")

    except httpx.HTTPStatusError as e:
        error_msg = f"OneDrive API error ({e.response.status_code}): {e.response.text}"
        return [types.TextContent(type="text", text=error_msg)]
    except Exception as e:
        return [types.TextContent(type="text", text=f"Error executing {name}: {str(e)}")]


async def main():
    """Run the OneDrive MCP server."""
    global _onedrive_client
    
    # Get access token from environment (passed by MCP client)
    access_token = os.getenv("ONEDRIVE_ACCESS_TOKEN")
    if not access_token:
        print("ERROR: ONEDRIVE_ACCESS_TOKEN environment variable not set", file=sys.stderr)
        sys.exit(1)
    
    # Initialize OneDrive client
    _onedrive_client = OneDriveClient(access_token)
    
    # Run the server using stdin/stdout streams
    async with stdio_server() as (read_stream, write_stream):
        await server.run(
            read_stream,
            write_stream,
            InitializationOptions(
                server_name="onedrive-server",
                server_version="0.1.0",
                capabilities=server.get_capabilities(
                    notification_options=NotificationOptions(),
                    experimental_capabilities={},
                ),
            ),
        )


if __name__ == "__main__":
    asyncio.run(main())
