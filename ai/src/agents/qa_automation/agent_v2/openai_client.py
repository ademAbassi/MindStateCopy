# ai/src/agents/qa_automation/agent_v2/openai_client.py
"""
OpenAI LLM client for QA Agent v2
"""
from langchain_openai import ChatOpenAI
from dotenv import load_dotenv
import os

load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
MODEL_QA_V2 = "gpt-4o"


def get_openai_llm():
    """Get OpenAI LLM for v2 agent"""
    return ChatOpenAI(
        model=MODEL_QA_V2,
        api_key=OPENAI_API_KEY,
        temperature=0,
        max_tokens=None,
        timeout=None,
        max_retries=2
    )
