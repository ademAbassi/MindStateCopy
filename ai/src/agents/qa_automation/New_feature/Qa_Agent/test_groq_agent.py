
import asyncio
import os
from dotenv import load_dotenv
from langchain.agents import create_agent 
from langchain_groq import ChatGroq
from langchain_mcp_adapters.tools import load_mcp_tools
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

# Load environment variables
load_dotenv()

# Define the server parameters for Chrome DevTools MCP
SERVER_PARAMS = StdioServerParameters(
    command="npx",
    args=["-y", "chrome-devtools-mcp@latest", "--channel=stable", "--isolated"], 
    env=None
)

async def main():
    # 1. Initialize Model
    api_key = os.getenv("GROQ_API_KEY")
    
    if not api_key:
        print("Warning: GROQ_API_KEY not found in environment variables.")
        return

    # Using the user provided configuration
    llm = ChatGroq(
        model="qwen/qwen3-32b",
        temperature=0,
        max_tokens=None,
        timeout=None,
        max_retries=2,
        api_key=api_key
    )

    # 2. Connect to MCP Server and load tools
    print("Connecting to MCP server...")
    async with stdio_client(SERVER_PARAMS) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            
            # Load tools from the Chrome DevTools MCP server
            mcp_tools = await load_mcp_tools(session)
            
            # Combine with any other tools if you have them
            tools = mcp_tools
            
            print(f"Loaded {len(tools)} tools from MCP server.")

            # 3. Create Agent
            # Using the signature requested/used in original file
            agent = create_agent(llm, tools=tools)
            
            print("Agent created successfully.")
            
            # 4. Test User Message Invoke
            print("\n" + "="*50)
            test_msg = "Navigate to https://example.com"
            print(f"Test Message: {test_msg}")
            print("="*50 + "\n")
            
            try:
                # Using ainvoke for async execution
                from langchain_core.messages import HumanMessage
                response = await agent.ainvoke({"messages": [HumanMessage(content=test_msg)]})
                print("\nResponse:")
                print(response)
            except Exception as e:
                print("Error invoking agent:")
                import traceback
                traceback.print_exc()

if __name__ == "__main__":
    asyncio.run(main())
