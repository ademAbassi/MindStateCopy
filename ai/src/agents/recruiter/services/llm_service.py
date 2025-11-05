# ai/src/agents/recruiter/services/llm_service.py
import json
import requests
from typing import Dict, Any
from ai.src.agents.recruiter.config.settings import settings
from ai.src.agents.recruiter.utils.logger import log

class LLMService:
    """Handle all LLM interactions for the recruiter agent."""

    def __init__(self):
        """Initialize with API key and model name from settings."""
        self.api_key = settings.openai_api_key
        self.model_name = settings.model_name
        self.endpoint = "https://api.openai.com/v1/chat/completions"
        log.info(f"LLM Service initialized with model: {self.model_name}")

    def call_llm(self, prompt: str, temperature: float = 0.0) -> str:
        """ Call OpenAI API with the given prompt using direct HTTP request """
        try:
            log.info(f"Calling LLM with model: {self.model_name}")

            # Prepare API call payload
            payload = {
                "model": self.model_name,
                "messages": [{"role": "user", "content": prompt}],
                "temperature": temperature,
            }


            headers = {
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.api_key}"
            }

            # Make API call via requests (instead of SDK)
            response = requests.post(self.endpoint, headers=headers, json=payload)
            response.raise_for_status()
            response_data = response.json()

            # Extract response text
            content = response_data["choices"][0]["message"]["content"]

            # Log usage and cost
            usage = response_data["usage"]
            input_tokens = usage["prompt_tokens"]
            output_tokens = usage["completion_tokens"]
            log.info(
                f"LLM call successful - Input tokens: {input_tokens}, "
            )

            return content

        except Exception as e:
            log.error(f"LLM API call failed: {e}")
            raise Exception(f"LLM API call failed: {e}")

    def call_llm_json(self, prompt: str, temperature: float = 0.0) -> Dict[Any, Any]:
        """ Call LLM and parse JSON response """
        raw_response = self.call_llm(prompt, temperature)

        # Parse JSON
        try:
            parsed = self.parse_json_response(raw_response)
            log.info("JSON response parsed successfully")
            return parsed

        except json.JSONDecodeError as e:
            log.error(f"Failed to parse JSON response: {e}")
            log.error(f"Raw response: {raw_response[:500]}...")  # Log first 500 chars
            raise Exception(f"Failed to parse JSON response: {e}")

    @staticmethod
    def parse_json_response(response: str) -> Dict[Any, Any]:
        """ Parse JSON from LLM response, handling common edge cases """
        cleaned = response.strip()

        if cleaned.startswith("```json"):
            cleaned = cleaned[7:]
        if cleaned.startswith("```"):
            cleaned = cleaned[3:]
        if cleaned.endswith("```"):
            cleaned = cleaned[:-3]

        cleaned = cleaned.strip()
        return json.loads(cleaned)


# Singleton instance
llm_service = LLMService()
