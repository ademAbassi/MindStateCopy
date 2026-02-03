# ai/src/agents/insight_agent/agent/llm_client.py
import os
from dotenv import load_dotenv
from langchain_openai import ChatOpenAI

load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT")

# Streaming LLM for user-facing chat responses
streaming_llm = ChatOpenAI(
    model="gpt-4.1-mini",
    temperature=0.0,
    streaming=True,
    api_key=OPENAI_API_KEY,
    timeout=60
)

# Non-streaming LLM for internal tool operations (planning, extraction, analysis)
# Prevents background tasks from leaking into the streaming chat output.
tools_llm = ChatOpenAI(
    model="gpt-4.1-mini",
    temperature=0.0,
    streaming=False,
    api_key=OPENAI_API_KEY,
    timeout=90
)
