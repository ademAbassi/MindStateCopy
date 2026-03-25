"""
LLM client for the CRM Agent.
Two clients: streaming (user-facing) and non-streaming (internal tool ops).
"""
import os
from dotenv import load_dotenv
from langchain_openai import ChatOpenAI
# from langchain_anthropic import ChatAnthropic

load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_CRM_AGENT")

# Streaming LLM — user-facing chat responses
streaming_llm = ChatOpenAI(
    model="gpt-4o",
    temperature=0.0,
    streaming=True,
    api_key=OPENAI_API_KEY,
    timeout=60,
)

# Non-streaming LLM — internal tool operations (scoring, SQL generation, email drafting)
tools_llm = ChatOpenAI(
    model="gpt-4o",
    temperature=0.0,
    streaming=False,
    api_key=OPENAI_API_KEY,
    timeout=90,
)

# ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY")

# # Streaming LLM — user-facing chat responses
# streaming_llm = ChatAnthropic(
#     model="claude-sonnet-4-5",
#     temperature=0.0,
#     streaming=True,
#     api_key=ANTHROPIC_API_KEY,
#     timeout=60,
# )
# # Non-streaming LLM — internal tool operations (scoring, SQL generation, email drafting)
# tools_llm = ChatAnthropic(
#     model="claude-sonnet-4-5",
#     temperature=0.0,
#     streaming=False,
#     api_key=ANTHROPIC_API_KEY,
#     timeout=90,
# )