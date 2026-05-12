# ai/src/agents/insight_agent/agent/llm_client.py
import os
from dotenv import load_dotenv
from langchain_openai import ChatOpenAI

load_dotenv()

# Market Analysis agent runs on Nebius Token Factory.
# Qwen3-235B-A22B-Instruct-2507 — confirmed available on Nebius (translator
# uses it in prod). The Thinking-2507 variant listed elsewhere in this repo
# is not deployed on Nebius Token Factory (404). Nova (3.5-397B) returns 503.
NEBIUS_API_KEY = os.getenv("NEBIUS_API_KEY")
NEBIUS_BASE_URL = "https://api.tokenfactory.nebius.com/v1/"
MODEL = "Qwen/Qwen3-235B-A22B-Instruct-2507"

# Streaming LLM for user-facing chat responses
streaming_llm = ChatOpenAI(
    model=MODEL,
    api_key=NEBIUS_API_KEY,
    base_url=NEBIUS_BASE_URL,
    temperature=0.3,
    streaming=True,
    max_tokens=12288,
    timeout=180,
)

# Non-streaming LLM for internal tool operations (planning, extraction, analysis)
# Prevents background tasks from leaking into the streaming chat output.
tools_llm = ChatOpenAI(
    model=MODEL,
    api_key=NEBIUS_API_KEY,
    base_url=NEBIUS_BASE_URL,
    temperature=0.0,
    streaming=False,
    max_tokens=12288,
    timeout=180,
)
