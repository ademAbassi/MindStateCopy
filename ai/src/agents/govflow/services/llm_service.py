from asyncio import log
import base64
import json
from typing import Any, Dict, Optional, Generator
import requests
from ai.src.agents.govflow.config.settings import settings
import os
from dotenv import load_dotenv
from ai.src.agents.govflow.utils.logger import log
import time
# from typing import Any, Dict, Optional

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
    
    def call_stream(self, prompt: str, temperature: float = 0, verbose: bool = True) -> Generator[str, None, None]:
        """
        Stream response from OpenAI API, yielding content chunks.
        Uses SSE format from OpenAI with stream=True.
        
        Args:
            prompt: The prompt to send to the LLM
            temperature: Sampling temperature
            verbose: If True, prints each token to console in real-time (like ChatGPT)
        """
        import sys
        
        payload = {
            "model": self.model_name,
            "messages": [{"role": "user", "content": prompt}],
            "temperature": temperature,
            "stream": True  
        }

        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key}"
        }

        log.info(f"[STREAM] Starting streaming call to {self.model_name}")
        if verbose:
            print(f"\n{'='*60}")
            print(f"[LLM STREAMING] Model: {self.model_name}")
            print(f"{'='*60}")
            print("[RESPONSE] ", end="", flush=True)
        
            response = requests.post(self.endpoint, json=payload, headers=headers, stream=True)
            response.raise_for_status()

        for line in response.iter_lines():
            if line:
                line = line.decode('utf-8')
                if line.startswith('data: '):
                    if line.strip() == 'data: [DONE]':
                        if verbose:
                            print(f"\n{'='*60}")
                            print("[STREAM] Completed")
                            print(f"{'='*60}\n")
                        log.info("[STREAM] Stream completed")
                        break
                    try:
                        json_data = json.loads(line[6:])  # Remove 'data: ' prefix
                        if 'choices' in json_data:
                            delta = json_data['choices'][0].get('delta', {})
                            content = delta.get('content', '')
                            if content:
                                if verbose:
                                    # Print each token in real-time to console
                                    print(content, end="", flush=True)
                                    sys.stdout.flush()
                                yield content
                    except json.JSONDecodeError:
                        pass
    
    def call_llm(self, prompt: str, temperature: float = 0.0, max_retries: int = 3) -> str:
        """ Call OpenAI API with the given prompt using direct HTTP request with retry logic """
        
        for attempt in range(max_retries):
            try:
                log.info(f"Calling LLM with model: {self.model_name} (attempt {attempt + 1}/{max_retries})")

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
                    f"LLM call successful - Input tokens: {input_tokens}, Output tokens: {output_tokens}"
                )

                return content

            except requests.exceptions.HTTPError as e:
                # Check if it's a 429 rate limit error
                if e.response.status_code == 429:
                    if attempt < max_retries - 1:  # Don't wait on last attempt
                        wait_time = 2 ** attempt  # Exponential backoff: 1s, 2s, 4s
                        log.warning(f"Rate limit hit (429). Retrying in {wait_time} seconds... (attempt {attempt + 1}/{max_retries})")
                        time.sleep(wait_time)
                        continue
                    else:
                        log.error(f"Rate limit exceeded after {max_retries} attempts")
                        raise Exception(f"LLM API rate limit exceeded after {max_retries} attempts. Please wait a few moments and try again.")
                else:
                    log.error(f"LLM API HTTP error: {e}")
                    raise Exception(f"LLM API call failed: {e}")
                    
            except Exception as e:
                log.error(f"LLM API call failed: {e}")
                raise Exception(f"LLM API call failed: {e}")
        
        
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
