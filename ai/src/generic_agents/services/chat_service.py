# ai/src/generic_agents/services/chat_service.py
import os
from typing import Optional
import openai
from fastapi import UploadFile, HTTPException
from openai import OpenAI

from ai.src.data.models import Agent
from ai.src.generic_agents.routes.prompt import BasePrompts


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
    user_message: str
) -> str:
    """ Get AI response from OpenAI """
    try:
        if enable_web_search:
            # Use the Responses API with the web_search tool
            client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
            response = client.responses.create(
                model=model,
                tools=[{"type": "web_search"}],
                input=user_message,
            )
            return response.output_text
        else:
            # Normal Chat API
            # Force temperature = 1 for specific models
            temp_value = temperature
            if model in ("gpt-5", "gpt-5-mini"):
                temp_value = 1
            
            response = openai.chat.completions.create(
                model=model,
                messages=messages,
                temperature=temp_value,
            )
            return response.choices[0].message.content
            
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"OpenAI call failed: {str(e)}")
