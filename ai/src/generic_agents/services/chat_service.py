# ai/src/generic_agents/services/chat_service.py
import os
from typing import Optional
import openai
from fastapi import UploadFile, HTTPException
from openai import OpenAI

from ai.src.platform_core.db.models import Agent
from ai.src.generic_agents.prompt import BasePrompts


def build_system_prompt(agent: Agent, enable_web_search: bool) -> str:
    """ Build the system prompt for the chat """
    base_prompt = BasePrompts.system_prompt() + agent.base_prompt
    
    if enable_web_search:
        web_search_instruction = (
            "\n\nYou have access to web search. Use it to answer questions about current events, "
            "recent developments, real-time information, or any topic requiring up-to-date data."
        )
        return base_prompt + web_search_instruction
    
    return base_prompt


async def handle_file_upload(file: UploadFile) -> dict:
    """ Handle file upload to OpenAI """
    print(f"Uploading file to OpenAI: {file.filename}")
    
    file_bytes = await file.read()
    
    uploaded = openai.files.create(
        file=(file.filename, file_bytes, file.content_type or "application/pdf"),
        purpose="assistants",
    )
    
    return {
        "file_id": uploaded.id,
        "filename": file.filename
    }


def build_openai_messages(system_prompt: str, message: str, file_data: Optional[dict] = None) -> list:
    """ Build the OpenAI messages array """
    openai_msgs = [
        {"role": "system", "content": system_prompt},
    ]
    
    user_content = [{"type": "text", "text": message}]
    
    if file_data:
        user_content.append({
            "type": "file",
            "file": {
                "file_id": file_data["file_id"],
            },
        })
    
    openai_msgs.append({"role": "user", "content": user_content})
    
    return openai_msgs


async def get_ai_response(
    model: str,
    messages: list,
    temperature: float,
    enable_web_search: bool,
    file_data: Optional[dict] = None
) -> str:
    """ Get AI response from OpenAI """
    try:
        # Force temperature = 1 for specific models
        temp_value = temperature
        if model in ("gpt-5", "gpt-5-mini"):
            temp_value = 1
            
        if enable_web_search:
            if file_data:
                # Web search + file: Use Chat Completions API
                # (Responses API doesn't support file attachments parameter)
                # The file is already in the messages array
                print("[WEB_SEARCH + FILE] Using Chat Completions API")
                response = openai.chat.completions.create(
                    model=model,
                    messages=messages,  # Contains system prompt, user message, and file
                    temperature=temp_value,
                )
                return response.choices[0].message.content
            else:
                # Web search only: Use Responses API for best web search capability
                print("[WEB_SEARCH ONLY] Using Responses API")
                client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
                
                # Build context-aware input from messages array
                context_parts = []
                
                for msg in messages:
                    if msg["role"] == "system":
                        context_parts.append(f"[System Instructions]\n{msg['content']}\n")
                    elif msg["role"] == "user":
                        content = msg.get("content", "")
                        if isinstance(content, list):
                            for item in content:
                                if item.get("type") == "text":
                                    context_parts.append(item.get("text", ""))
                        else:
                            context_parts.append(content)
                
                combined_input = "\n\n".join(context_parts)

                response = client.responses.create(
                    model=model,
                    tools=[{"type": "web_search"}],
                    input=combined_input,
                )
                return response.output_text
        else:
            # Normal Chat API without web search
            response = openai.chat.completions.create(
                model=model,
                messages=messages,
                temperature=temp_value,
            )
            return response.choices[0].message.content
            
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"OpenAI call failed: {str(e)}")
