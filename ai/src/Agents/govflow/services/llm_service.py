import json
import requests
from src.agents.govflow.config.settings import settings


class LLMService:

    def __init__(self):
        self.api_key = settings.OPENAI_API_KEY_GOVFLOW
        self.model = "gpt-4o-mini"    # même modèle que ton agent initial
        self.endpoint = "https://api.openai.com/v1/chat/completions"

    def call(self, prompt: str, temperature: float = 0):
        """Appel simple au modèle comme ChatOpenAI.invoke()."""

        payload = {
            "model": self.model,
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
