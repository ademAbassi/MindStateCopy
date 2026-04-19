# ai/src/agents/insight_agent/agent/llm_client.py
import os
from dotenv import load_dotenv
from langchain_openai import ChatOpenAI

load_dotenv()

# Market Analysis agent runs on Nebius Token Factory (MindState AI Nova)
# Nova = Qwen/Qwen3.5-397B-A17B-fast — flagship fast MoE (397B total / 17B active)
# Great balance of reasoning + streaming latency for analytical chat + tool use.
NEBIUS_API_KEY = os.getenv("NEBIUS_API_KEY")
NEBIUS_BASE_URL = "https://api.tokenfactory.nebius.com/v1/"
NOVA_MODEL = "Qwen/Qwen3.5-397B-A17B-fast"

# Streaming LLM for user-facing chat responses
streaming_llm = ChatOpenAI(
    model=NOVA_MODEL,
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
    model=NOVA_MODEL,
    api_key=NEBIUS_API_KEY,
    base_url=NEBIUS_BASE_URL,
    temperature=0.0,
    streaming=False,
    max_tokens=12288,
    timeout=180,
)
