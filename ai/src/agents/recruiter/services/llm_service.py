# ai/src/agents/recruiter/services/llm_service.py
import json
import openai
from typing import Optional, Dict, Any
from ai.src.agents.recruiter.config.settings import settings
from ai.src.agents.recruiter.utils.logger import log
from ai.src.utils.cost import calculate_cost, log_usage


class LLMService:
    """Handle all LLM interactions for the recruiter agent."""

    def __init__(self):
        """Initialize OpenAI client with API key from settings."""
        openai.api_key = settings.openai_api_key
        self.model_name = settings.model_name
        log.info(f"LLM Service initialized with model: {self.model_name}")

    def call_llm(self, prompt: str, temperature: float = 0.0, max_tokens: Optional[int] = None) -> str:
        """ Call OpenAI API with the given prompt """
        try:
            log.info(f"Calling LLM with model: {self.model_name}")

            # Prepare API call parameters
            params = {
                "model": self.model_name,
                "messages": [{"role": "user", "content": prompt}],
                "temperature": temperature,
            }

            if max_tokens:
                params["max_tokens"] = max_tokens

            # Make API call
            response = openai.ChatCompletion.create(**params)

            # Extract response text
            content = response["choices"][0]["message"]["content"]

            # Log usage and cost
            usage = response["usage"]
            input_tokens = usage["prompt_tokens"]
            output_tokens = usage["completion_tokens"]
            cost = calculate_cost(self.model_name, input_tokens, output_tokens)

            log_usage(self.model_name, input_tokens, output_tokens, cost)

            log.info(
                f"LLM call successful - Input tokens: {input_tokens}, "
                f"Output tokens: {output_tokens}, Cost: ${cost:.6f}"
            )

            return content

        except Exception as e:
            log.error(f"LLM API call failed: {e}")
            raise Exception(f"LLM API call failed: {e}")

    def call_llm_json(self, prompt: str, temperature: float = 0.0, max_tokens: Optional[int] = None) -> Dict[Any, Any]:
        """ Call LLM and parse JSON response """
        # Get raw response
        raw_response = self.call_llm(prompt, temperature, max_tokens)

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
