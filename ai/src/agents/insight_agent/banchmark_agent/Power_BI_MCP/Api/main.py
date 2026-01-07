"""
Power BI Agent - FastAPI Chat Endpoint
Streaming chat API that integrates with Agent_Direct.py
"""

import asyncio
import os
from typing import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, AIMessage, ToolMessage, SystemMessage
from langchain_mcp_adapters.tools import load_mcp_tools
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

load_dotenv()

# Disable debug mode
import langchain
langchain.debug = False

SERVER_PARAMS = StdioServerParameters(
    command="C:\\Users\\Wassim ATTIA\\Downloads\\analysis-services.powerbi-modeling-mcp-0.1.8@win32-x64\\extension\\server\\powerbi-modeling-mcp.exe",
    args=["--start"], 
    env={}
)

# Global variables for MCP session and tools
mcp_context = None
mcp_session = None
tools = None
llm = None
llm_with_tools = None

@asynccontextmanager
async def lifespan(app: FastAPI):
    """FastAPI lifespan manager"""
    global mcp_context, mcp_session, tools, llm, llm_with_tools
    
    api_key = os.getenv("OPENAI_API_KEY_INSIGHT")
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY_INSIGHT not found in environment")
    
    llm = ChatOpenAI(model="gpt-4o", temperature=0, api_key=api_key, streaming=True)
    
    # Initialize MCP session properly within the lifespan context
    async with stdio_client(SERVER_PARAMS) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            mcp_session = session
            
            # Load tools
            all_tools = await load_mcp_tools(session)
            tools = [t for t in all_tools if t.name in ["connection_operations", "batch_table_operations"]]
            
            # Bind tools
            llm_with_tools = llm.bind_tools(tools, tool_choice="auto", parallel_tool_calls=False)
            
            print(f"✅ Agent initialized with {len(tools)} tools: {[t.name for t in tools]}")
            
            yield
            
            print("✅ Shutting down agent...")

app = FastAPI(
    title="Power BI Agent API",
    description="Streaming chat API for Power BI operations",
    version="1.0.0",
    lifespan=lifespan
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class ChatRequest(BaseModel):
    message: str
    conversation_history: list[dict] = []

class ChatResponse(BaseModel):
    response: str
    token_usage: dict

async def stream_agent_response(conversation: list) -> AsyncIterator[str]:
    """Stream the agent response with tool execution"""
    global llm_with_tools, llm, tools
    
    # Initial response
    response = None
    async for chunk in llm_with_tools.astream(conversation):
        if chunk.content:
            yield f"data: {chunk.content}\n\n"
        if not response:
            response = chunk
        else:
            response += chunk
    
    conversation.append(response)
    
    # Execute tool calls if any
    if response.tool_calls:
        for tool_call in response.tool_calls:
            tool_name = tool_call['name']
            tool_args = tool_call['args']
            tool_id = tool_call['id']
            
            # Find and execute tool
            tool = next((t for t in tools if t.name == tool_name), None)
            if tool:
                try:
                    result = await tool.ainvoke(tool_args)
                    conversation.append(ToolMessage(
                        content=str(result),
                        tool_call_id=tool_id
                    ))
                except Exception as e:
                    conversation.append(ToolMessage(
                        content=f"Error: {str(e)}",
                        tool_call_id=tool_id
                    ))
        
        # Get final response after tool execution
        final_response = None
        async for chunk in llm_with_tools.astream(conversation):
            if chunk.content:
                yield f"data: {chunk.content}\n\n"
            if not final_response:
                final_response = chunk
            else:
                final_response += chunk
        
        conversation.append(final_response)
        
        # Handle nested tool calls
        if final_response.tool_calls:
            for tool_call in final_response.tool_calls:
                tool_name = tool_call['name']
                tool_args = tool_call['args']
                tool_id = tool_call['id']
                
                tool = next((t for t in tools if t.name == tool_name), None)
                if tool:
                    try:
                        result = await tool.ainvoke(tool_args)
                        conversation.append(ToolMessage(content=str(result), tool_call_id=tool_id))
                    except Exception as e:
                        conversation.append(ToolMessage(content=f"Error: {str(e)}", tool_call_id=tool_id))
            
            # Final text response
            async for chunk in llm.astream(conversation):
                if chunk.content:
                    yield f"data: {chunk.content}\n\n"
    
    yield "data: [DONE]\n\n"

@app.post("/chat")
async def chat_endpoint(request: ChatRequest):
    """
    Chat endpoint with streaming support
    
    Example:
    ```
    curl -X POST http://localhost:8000/chat \
      -H "Content-Type: application/json" \
      -d '{"message": "Connect to SalesData", "conversation_history": []}'
    ```
    """
    if not llm_with_tools:
        raise HTTPException(status_code=503, detail="Agent not initialized")
    
    # Build conversation
    system_msg = SystemMessage(content="Power BI assistant. Use tools to answer. connectionName = filename user provides.")
    conversation = [system_msg]
    
    # Add history
    for msg in request.conversation_history:
        if msg["role"] == "user":
            conversation.append(HumanMessage(content=msg["content"]))
        elif msg["role"] == "assistant":
            conversation.append(AIMessage(content=msg["content"]))
    
    # Add current message
    conversation.append(HumanMessage(content=request.message))
    
    return StreamingResponse(
        stream_agent_response(conversation),
        media_type="text/event-stream"
    )

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "agent_initialized": llm_with_tools is not None,
        "tools_loaded": len(tools) if tools else 0
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)
