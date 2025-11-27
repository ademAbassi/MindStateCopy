from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage, AIMessage
from typing import List, Dict, Any
from ai.src.agents.copilot_agent.config.settings import settings

class LLMService:

    def __init__(self):
        self.model_name = settings.model_name
        self.api_key = settings.OPENAI_API_KEY_COPILOT_AGENT

        # Core ChatOpenAI client (function calling capable)
        self.llm = ChatOpenAI(
            model=self.model_name,
            temperature=0,
            api_key=self.api_key
        )

    def run_llm(self, messages: List[Any], tools: List[Any] = None):
        """
        Run the LLM with optional tools and tool-calling enabled.
        """

        # Bind tools if provided
        if tools:
            llm = self.llm.bind_tools(tools)
        else:
            llm = self.llm

        # Call OpenAI
        response = llm.invoke(messages)
        return response

# Singleton instance
llm_service = LLMService()
