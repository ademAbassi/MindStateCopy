# ai/src/generic_agents/mcp/integrations_server.py
import asyncio
from mcp.server.models import InitializationOptions
import mcp.types as types
from mcp.server import NotificationOptions, Server
from mcp.server.stdio import stdio_server

# Create a server instance
server = Server("integrations-server")

@server.list_tools()
async def handle_list_tools() -> list[types.Tool]:
    """
    List available tools.
    Initially empty, new tools (GDrive, Slack, etc.) will be added here.
    """
    return [
        # Example Tool (Placeholder for verification)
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
        raise ValueError("Arguments are required")

    # Future integration logic goes here
    # if name == "echo":
    #     return [types.TextContent(type="text", text=f"Echo: {arguments.get('message')}")]
    
    raise ValueError(f"Unknown tool: {name}")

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
