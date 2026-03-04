# ai/src/agents/scrapper/services/llm_service.py
import json
import os
import requests

from typing import Dict, Any
from dotenv import load_dotenv

from ai.src.agents.scrapper.utils.logger import log

load_dotenv()

# LLM configuration
API_KEY = os.getenv("OPENAI_API_KEY_SCRAPPER")
MODEL_NAME = "gpt-4o"
ENDPOINT = "https://api.openai.com/v1/chat/completions"


def call_llm(prompt: str, temperature: float = 0.0) -> str:
    """Call OpenAI API with the given prompt using direct HTTP request."""
    try:
        log.info(f"[LLM_SERVICE] Calling LLM with model: {MODEL_NAME}")

        payload = {
            "model": MODEL_NAME,
            "messages": [{"role": "user", "content": prompt}],
            "temperature": temperature,
        }

        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {API_KEY}"
        }

        response = requests.post(ENDPOINT, headers=headers, json=payload)
        response.raise_for_status()
        response_data = response.json()

        content = response_data["choices"][0]["message"]["content"]

        usage = response_data["usage"]
        log.info(
            f"[LLM_SERVICE] LLM call successful - Input: {usage['prompt_tokens']} tokens, "
            f"Output: {usage['completion_tokens']} tokens"
        )

        return content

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
    cleaned = response.strip()

    if cleaned.startswith("```json"):
        cleaned = cleaned[7:]
    if cleaned.startswith("```"):
        cleaned = cleaned[3:]
    if cleaned.endswith("```"):
        cleaned = cleaned[:-3]

    cleaned = cleaned.strip()
    return json.loads(cleaned)
