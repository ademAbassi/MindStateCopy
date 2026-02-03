"""
Power BI Agent - Direct Tool Calling (Maximum Cost Optimization)
No agent framework - direct LLM invocation with manual tool execution
"""

import asyncio
import os
import time
import re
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

async def stream_response(chain, input_data):
    chunks = []
    has_printed_prefix = False
    
    async for chunk in chain.astream(input_data):
        chunks.append(chunk)
        if chunk.content:
            if not has_printed_prefix:
                print("Agent: ", end="", flush=True)
                has_printed_prefix = True
            print(chunk.content, end="", flush=True)
            
    if has_printed_prefix:
        print("\n")
        
    if not chunks:
        return await chain.ainvoke(input_data)
        
    final_msg = chunks[0]
    for c in chunks[1:]:
        final_msg += c
    return final_msg

async def main():
    api_key = os.getenv("OPENAI_API_KEY_INSIGHT")
    if not api_key:
        print("Error: OPENAI_API_KEY_INSIGHT not found")
        return

    print("Starting Power BI Agent (Direct Mode - Ultra Cost Optimized)...\n")
    
    llm = ChatOpenAI(model="gpt-4o", temperature=0, api_key=api_key, streaming=True)
    
    async with stdio_client(SERVER_PARAMS) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            
            # Load ONLY 2 tools
            all_tools = await load_mcp_tools(session)
            tools = [t for t in all_tools if t.name in ["connection_operations", "batch_table_operations"]]
            
            print(f"✅ Loaded {len(tools)} tools: {[t.name for t in tools]}\n")
            
            # Bind tools with AUTO choice
            llm_with_tools = llm.bind_tools(tools, tool_choice="auto", parallel_tool_calls=False)
            
            # Minimal system prompt
            system_msg = SystemMessage(content="Power BI assistant. Use tools to answer. connectionName = filename user provides.")
            
            # Token tracking
            total_input, total_output, total_cost, count = 0, 0, 0.0, 0
            INPUT_PRICE, OUTPUT_PRICE = 2.50, 10.00
            
            print("="*60)
            print("Power BI Agent Ready")
            print("="*60 + "\n")
            
            conversation = [system_msg]
            
            while True:
                user_input = input("You: ").strip()
                
                if not user_input or user_input.lower() in ['exit', 'quit']:
                    break
                
                # INTERCEPT connection commands
                if "connect" in user_input.lower():
                    cleaned = re.sub(r'\b(connect|to|the|a|power\s*bi|desktop|file|model)\b', '', user_input.lower()).strip()
                    if cleaned:
                        print(f"[Auto: Discovering Power BI instances and connecting to '{cleaned}']")
                        user_input = f"First call connection_operations with operation 'ListLocalInstances' to discover available Power BI Desktop files. Then connect to the one matching '{cleaned}'."
                
                conversation.append(HumanMessage(content=user_input))
                
                start = time.time()
                
                try:
                    # Direct invocation with timeout and streaming
                    response = await asyncio.wait_for(
                        stream_response(llm_with_tools, conversation),
                        timeout=60
                    )
                    
                    response_time = time.time() - start
                    
                    # Track tokens
                    input_tokens = response.response_metadata.get('token_usage', {}).get('prompt_tokens', 0)
                    output_tokens = response.response_metadata.get('token_usage', {}).get('completion_tokens', 0)
                    
                    total_input += input_tokens
                    total_output += output_tokens
                    count += 1
                    
                    input_cost = (input_tokens / 1_000_000) * INPUT_PRICE
                    output_cost = (output_tokens / 1_000_000) * OUTPUT_PRICE
                    request_cost = input_cost + output_cost
                    total_cost += request_cost
                    
                    conversation.append(response)
                    
                    # Execute tool calls if any
                    if response.tool_calls:
                        # print(f"\n🔧 Executing {len(response.tool_calls)} tool call(s)...\n")
                        
                        for tool_call in response.tool_calls:
                            tool_name = tool_call['name']
                            tool_args = tool_call['args']
                            tool_id = tool_call['id']
                            
                            # print(f"Tool: {tool_name}")
                            # print(f"Args: {tool_args}")
                            
                            # Find and execute tool
                            tool = next((t for t in tools if t.name == tool_name), None)
                            if tool:
                                try:
                                    result = await tool.ainvoke(tool_args)
                                    # print(f"✅ Result: {result}\n")
                                    
                                    conversation.append(ToolMessage(
                                        content=str(result),
                                        tool_call_id=tool_id
                                    ))
                                except Exception as e:
                                    error_msg = f"Error: {str(e)}"
                                    # print(f"❌ {error_msg}\n")
                                    conversation.append(ToolMessage(
                                        content=error_msg,
                                        tool_call_id=tool_id
                                    ))
                        
                        # Get final response after tool execution
                        final_response = await stream_response(llm_with_tools, conversation)
                        conversation.append(final_response)
                        
                        # If the final response also has tool calls, execute them too
                        if final_response.tool_calls:
                            # print(f"🔧 Executing {len(final_response.tool_calls)} additional tool call(s)...\n")
                            
                            for tool_call in final_response.tool_calls:
                                tool_name = tool_call['name']
                                tool_args = tool_call['args']
                                tool_id = tool_call['id']
                                
                                # print(f"Tool: {tool_name}")
                                # print(f"Args: {tool_args}")
                                
                                tool = next((t for t in tools if t.name == tool_name), None)
                                if tool:
                                    try:
                                        result = await tool.ainvoke(tool_args)
                                        # print(f"✅ Result: {result}\n")
                                        conversation.append(ToolMessage(content=str(result), tool_call_id=tool_id))
                                    except Exception as e:
                                        error_msg = f"Error: {str(e)}"
                                        # print(f"❌ {error_msg}\n")
                                        conversation.append(ToolMessage(content=error_msg, tool_call_id=tool_id))
                            
                            # Final text response after all tools
                            final_text = await stream_response(llm, conversation)
                            conversation.append(final_text)
                            # print(f"Agent: {final_text.content}\n")
                        else:
                            pass # print(f"Agent: {final_response.content}\n")
                    else:
                        pass # No tool calls - direct response
                        # print(f"Agent: {response.content}\n")
                    
                    # Print token stats
                    print("─" * 60)
                    print(f"📊 Token Usage (Request #{count}):")
                    print(f"   Input: {input_tokens:,} tokens (${input_cost:.4f})")
                    print(f"   Output: {output_tokens:,} tokens (${output_cost:.4f})")
                    print(f"   Total: {input_tokens + output_tokens:,} tokens (${request_cost:.4f})")
                    print(f"   ⏱️ Response time: {response_time:.1f}s")
                    print(f"\n💰 Session Total: {total_input + total_output:,} tokens (${total_cost:.4f})")
                    print("─" * 60 + "\n")
                    
                except asyncio.TimeoutError:
                    print("⏱️ Request timed out (60s limit)\n")
                    conversation.pop()  # Remove the unanswered question
                except Exception as e:
                    print(f"❌ Error: {str(e)}\n")
                    conversation.pop()
            
            print("\nShutting down. Goodbye!")

if __name__ == "__main__":
    asyncio.run(main())
