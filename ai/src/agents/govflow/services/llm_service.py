from asyncio import log
import json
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

    def call_json(self, prompt: str):
        """Appel + parsing JSON exact comme dans tes agents."""
        raw = self.call(prompt)

        try:
            cleaned = raw.strip().replace("```json", "").replace("```", "")
            return json.loads(cleaned)
        except:
            raise ValueError(f"Invalid JSON returned by LLM:\n{raw}")
        
        
    


# Instance globale (comme FinanceBot)
llm_service = LLMService()
