
import asyncio
import os
from dotenv import load_dotenv
from langchain.agents import create_agent 
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage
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
    # Get the API key from environment variables
    api_key = os.getenv("OPENAI_API_KEY")
    
    if not api_key:
        print("Warning: OPENAI_API_KEY not found in environment variables.")

    # Using the user provided configuration
    llm = ChatOpenAI(
        model="gpt-4o",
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
            # Using the signature requested: create_agent(model, tools=tools)
            agent = create_agent(llm, tools=tools)
            
            print("Agent created successfully.")
            
            # 4. Test the Agent
            test_query = "download the login page of ai.mindstate.tech as pdf file"
            print(f"\n--- Running Test Query ---")
            print(f"Query: {test_query}")
            
            try:
                # Using ainvoke with the correct messages format
                response = await agent.ainvoke({"messages": [HumanMessage(content=test_query)]})
                print("\n--- Agent Response ---")
                if "messages" in response and len(response["messages"]) > 0:
                    print(response["messages"][-1].content)
                else:
                    print(response)
            except Exception as e:
                print(f"\nAn error occurred while invoking the agent: {e}")
                import traceback
                traceback.print_exc()


if __name__ == "__main__":
    asyncio.run(main())
