# ai/src/agents/insight_agent/agent/llm_client.py
"""LLM client configuration for the Insight Agent."""

import os
from dotenv import load_dotenv
from langchain_openai import ChatOpenAI

load_dotenv(
    dotenv_path=os.path.join(os.path.dirname(__file__), "../../../.env")
)

# Streaming LLM for user-facing chat responses
streaming_llm = ChatOpenAI(
    model="gpt-4o",
    temperature=0.0,
    streaming=True,
    openai_api_key=os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT"),
    timeout=60
)

# Non-streaming LLM for internal tool operations (planning, extraction, analysis)
# Prevents background tasks from leaking into the streaming chat output.
tools_llm = ChatOpenAI(
    model="gpt-4o",
    temperature=0.0,
    streaming=False,
    openai_api_key=os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT"),
    timeout=90
)
