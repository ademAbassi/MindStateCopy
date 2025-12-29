"""
GovFlow LangChain LLM Service

LLM service using langchain_openai.ChatOpenAI instead of direct HTTP requests.
Provides compatible API with original llm_service for easy migration.
"""
import json
from typing import Any, Dict
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage
from ai.src.agents.govflow_langchain.config import settings


class LangChainLLMService:
    """LLM service using LangChain's ChatOpenAI"""
    
    def __init__(self):
        """Initialize with ChatOpenAI from settings."""
        self.llm = ChatOpenAI(
            model=settings.model_name,
            api_key=settings.OPENAI_API_KEY_GOVFLOW,
            temperature=settings.AGENT_TEMPERATURE,
        )
        print(f"[LLM Service] Initialized with model: {settings.model_name}, temperature: {settings.AGENT_TEMPERATURE}")
    
    def call_llm(self, prompt: str, temperature: float = None) -> str:
        """
        Call OpenAI API with the given prompt using LangChain's ChatOpenAI.
        
        Args:
            prompt: The prompt to send to the LLM
            temperature: Temperature setting for response randomness
        
        Returns:
            str: The LLM's text response
        """
        try:
            # Use default temperature from settings if not specified
            if temperature is None:
                temperature = settings.AGENT_TEMPERATURE
            
            print(f"[LLM Service] Calling LLM with temperature: {temperature}")
            
            # Create a new LLM instance with specified temperature if different from default
            if temperature != settings.AGENT_TEMPERATURE:
                llm = ChatOpenAI(
                    model=settings.model_name,
                    api_key=settings.OPENAI_API_KEY_GOVFLOW,
                    temperature=temperature,
                )
            else:
                llm = self.llm
            
            # Invoke LLM
            message = HumanMessage(content=prompt)
            response = llm.invoke([message])
            
            # Extract content
            content = response.content
            
            print(f"[LLM Service] LLM call successful - Response length: {len(content)} chars")
            
            return content
        
        except Exception as e:
            print(f"[LLM Service] LLM API call failed: {e}")
            raise Exception(f"LLM API call failed: {e}")
    
    def call_llm_json(self, prompt: str, temperature: float = None) -> Dict[Any, Any]:
        """
        Call LLM and parse JSON response.
        
        Args:
            prompt: The prompt to send to the LLM
            temperature: Temperature setting for response randomness
        
        Returns:
            Dict: Parsed JSON response
        """
        raw_response = self.call_llm(prompt, temperature)
        
        # Parse JSON
        try:
            parsed = self.parse_json_response(raw_response)
            print(f"[LLM Service] JSON response parsed successfully")
            return parsed
        
        except json.JSONDecodeError as e:
            print(f"[LLM Service] Failed to parse JSON response: {e}")
            print(f"[LLM Service] Raw response: {raw_response[:500]}...")
            raise Exception(f"Failed to parse JSON response: {e}")
    
    def call(self, prompt: str, temperature: float = None) -> str:
        """
        Simple call to the model (alias for call_llm).
        
        Args:
            prompt: The prompt to send to the LLM
            temperature: Temperature setting for response randomness
        
        Returns:
            str: The LLM's text response
        """
        return self.call_llm(prompt, temperature)
    
    def call_json(self, prompt: str, temperature: float = None) -> Dict[Any, Any]:
        """
        Call + JSON parsing (alias for call_llm_json).
        
        Args:
            prompt: The prompt to send to the LLM
            temperature: Temperature setting for response randomness
        
        Returns:
            Dict: Parsed JSON response
        """
        return self.call_llm_json(prompt, temperature)
    
    @staticmethod
    def parse_json_response(response: str) -> Dict[Any, Any]:
        """
        Parse JSON from LLM response, handling common edge cases.
        
        Args:
            response: Raw LLM response string
        
        Returns:
            Dict: Parsed JSON object
        """
        cleaned = response.strip()
        
        # Remove markdown code blocks
        if cleaned.startswith("```json"):
            cleaned = cleaned[7:]
        if cleaned.startswith("```"):
            cleaned = cleaned[3:]
        if cleaned.endswith("```"):
            cleaned = cleaned[:-3]
        
        cleaned = cleaned.strip()
        return json.loads(cleaned)


# Global instance (singleton pattern like original)
llm_service = LangChainLLMService()
