# ai/src/agents/scrapper/services/llm_service.py
import json
import os
from typing import Dict, Any
from dotenv import load_dotenv

from ai.src.agents.scrapper.utils.logger import log

load_dotenv()

# We keep this as default if no provider is specified
DEFAULT_MODEL_NAME = "gpt-4o"


def _get_llm(temperature: float = 0.0):
    """Factory to get the right LangChain chat model based on LLM_PROVIDER."""
    provider = os.getenv("LLM_PROVIDER", "openai").lower()
    
    if provider == "anthropic":
        from langchain_anthropic import ChatAnthropic
        return ChatAnthropic(
            model="claude-3-5-sonnet-latest",
            api_key=os.getenv("ANTHROPIC_API_KEY"),
            temperature=temperature
        )
    elif provider == "groq":
        from langchain_groq import ChatGroq
        return ChatGroq(
            model="llama-3.1-70b-versatile",
            api_key=os.getenv("GROQ_API_KEY"),
            temperature=temperature
        )
    else:  # default to openai
        from langchain_openai import ChatOpenAI
        return ChatOpenAI(
            model=DEFAULT_MODEL_NAME,
            api_key=os.getenv("OPENAI_API_KEY_SCRAPPER"),
            temperature=temperature
        )


def call_llm(prompt: str, temperature: float = 0.0) -> str:
    """Call LLM via LangChain with the given prompt."""
    from langchain_core.messages import HumanMessage
    try:
        provider = os.getenv("LLM_PROVIDER", "openai").lower()
        log.info(f"[LLM_SERVICE] Calling LLM via LangChain (Provider: {provider})")

        llm = _get_llm(temperature)
        response = llm.invoke([HumanMessage(content=prompt)])
        
        # Log usage if available
        usage = response.usage_metadata
        if usage:
            log.info(
                f"[LLM_SERVICE] LLM call successful - Input: {usage.get('input_tokens', 0)} tokens, "
                f"Output: {usage.get('output_tokens', 0)} tokens"
            )
        else:
            log.info(f"[LLM_SERVICE] LLM call successful (No token usage info)")

        return response.content

    except Exception as e:
        log.error(f"[LLM_SERVICE] LLM API call failed: {e}")
        raise


def call_llm_json(prompt: str, temperature: float = 0.0) -> Dict[Any, Any]:
    """Call LLM and parse JSON response."""
    raw_response = call_llm(prompt, temperature)

    try:
        parsed = parse_json_response(raw_response)
        log.info(f"[LLM_SERVICE] JSON response parsed successfully")
        return parsed
    except json.JSONDecodeError as e:
        log.error(f"[LLM_SERVICE] Failed to parse JSON response: {e}")
        log.error(f"[LLM_SERVICE] Raw response: {raw_response[:500]}...")
        raise


def parse_json_response(response: str) -> Dict[Any, Any]:
    """Parse JSON from LLM response, handling common edge cases."""
    if not isinstance(response, str):
        # In case the model itself returned dict/list directly without us knowing
        # Some structured output mechanisms do this. We ensure str first.
        if isinstance(response, dict):
            return response

    cleaned = response.strip()

    if cleaned.startswith("```json"):
        cleaned = cleaned[7:]
    if cleaned.startswith("```"):
        cleaned = cleaned[3:]
    if cleaned.endswith("```"):
        cleaned = cleaned[:-3]

    cleaned = cleaned.strip()
    return json.loads(cleaned)
