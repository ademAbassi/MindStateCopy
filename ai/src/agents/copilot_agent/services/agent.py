from langchain_core.messages import HumanMessage, AIMessage, SystemMessage, ToolMessage
from ai.src.agents.copilot_agent.services.llm_service import llm_service
from ai.src.agents.copilot_agent.services.sharepoint_tools import (
    access_sharepoint_tool,
    search_sharepoint_tool,
    get_sharepoint_document_tool,
)
from ai.src.agents.copilot_agent.prompts import COPILOT_SYSTEM_PROMPT
from typing import List, Dict

TOOLS = [
    access_sharepoint_tool,
    search_sharepoint_tool,
    get_sharepoint_document_tool,
]

class CopilotAgent:

    def __init__(self):
        self.credentials = None
        self.system_prompt = COPILOT_SYSTEM_PROMPT.format(
                user_query="",
                conversation_context=""
            )
        self.messages = [SystemMessage(content=self.system_prompt)]

    def run(self, user_query: str):
        """
        Main Copilot reasoning loop.
        """
        import json

        conversation_summary = "\n".join(
            f"{msg.type.upper()}: {msg.content}"
            for msg in self.messages[-8:]
            if isinstance(msg, (HumanMessage, AIMessage))
        )

        updated_system_prompt = COPILOT_SYSTEM_PROMPT.format(
            user_query=user_query,
            conversation_context=conversation_summary
        )

        # Add user query to conversation
        self.messages[0].content = updated_system_prompt

        self.messages.append(HumanMessage(content=user_query))  
        
        while True:
            # 1. Call LLM (with tools enabled)
            response = llm_service.run_llm(self.messages, tools=TOOLS)

            # 2. If LLM wants to call a tool
            tool_calls = response.tool_calls

            if tool_calls:
                self.messages.append(
                    AIMessage(
                        content="",
                        tool_calls=tool_calls
                    )
                )
                for call in tool_calls:
                    tool_name = call["name"]
                    tool_args = call["args"]
                    
                    if isinstance(tool_args, str):
                        tool_args = json.loads(tool_args)

                    tool_args["credentials"] = self.credentials
                    # print("TOOLS:", TOOLS)
                    # for t in TOOLS:
                    #     print("Tool name:", t.name)

                    # Execute mapped tool
                    if tool_name == "access_sharepoint_tool":
                        result = access_sharepoint_tool.invoke(tool_args)

                    elif tool_name == "search_sharepoint_tool":
                        result = search_sharepoint_tool.invoke(tool_args)

                    elif tool_name == "get_sharepoint_document_tool":
                        result = get_sharepoint_document_tool.invoke(tool_args)

                    # Push tool result back into conversation
                    self.messages.append(
                        ToolMessage(
                            tool_call_id=call["id"],
                            name=tool_name,
                            content=json.dumps(result)
                        )
                    )

                    print(self.messages)

                # Continue loop until final answer
                continue

            # 3. No tool calls → final answer
            return {
                "answer": response.content,
                "messages": self.messages
            }
