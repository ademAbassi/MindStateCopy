from asyncio import log
import json
from typing import Any, Dict
import requests
from ai.src.agents.govflow.config.settings import settings
import os
from dotenv import load_dotenv
from ai.src.agents.govflow.utils.logger import log


print("settings",settings.model_name)

class LLMService:
    def __init__(self):
        """Initialize with API key and model name from settings."""
        self.api_key = settings.OPENAI_API_KEY_GOVFLOW
        self.model_name = settings.model_name
        self.endpoint = "https://api.openai.com/v1/chat/completions"
        log.info(f"LLM Service initialized with model: {self.model_name}")

    

    def call(self, prompt: str, temperature: float = 0):
        """Appel simple au modèle comme ChatOpenAI.invoke()."""

        payload = {
            "model": self.model_name,
            "messages": [
                {"role": "user", "content": prompt}
            ],
            "temperature": temperature,
        }

        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key}"
        }

        response = requests.post(self.endpoint, json=payload, headers=headers)
        response.raise_for_status()

        # On retourne exactement le content comme ton agent initial
        return response.json()["choices"][0]["message"]["content"]
    
    
    def call_llm_json(self, prompt: str, temperature: float = 0.0) -> Dict[Any, Any]:
        """ Call LLM and parse JSON response """
        raw_response = self.call(prompt, temperature)

        # Parse JSON
        try:
            parsed = self.parse_json_response(raw_response)
            print(parsed)
            log.info("JSON response parsed successfully")
            return parsed

        except json.JSONDecodeError as e:
            log.error(f"Failed to parse JSON response: {e}")
            log.error(f"Raw response: {raw_response[:500]}...")  # Log first 500 chars
            raise Exception(f"Failed to parse JSON response: {e}")

    def call_json(self, prompt: str):
        """Appel + parsing JSON exact comme dans tes agents."""
        raw = self.call(prompt)

        try:
            cleaned = raw.strip().replace("```json", "").replace("```", "")
            return json.loads(cleaned)
        except:
            raise ValueError(f"Invalid JSON returned by LLM:\n{raw}")
        
    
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
        
        
    


# Instance globale (comme FinanceBot)
llm_service = LLMService()
