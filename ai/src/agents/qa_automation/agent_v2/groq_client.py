# ai/src/agents/qa_automation/agent_v2/groq_client.py
"""
Groq LLM client for QA Agent v2
"""
from langchain_groq import ChatGroq
from dotenv import load_dotenv
import os

load_dotenv()

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
MODEL_GROQ = "llama-3.3-70b-versatile"


def get_groq_llm():
    """Get Groq LLM for v2 agent"""
    if not GROQ_API_KEY:
        raise ValueError("GROQ_API_KEY not found in environment variables")
    
    return ChatGroq(
        model=MODEL_GROQ,
        temperature=0,
        max_tokens=None,
        timeout=None,
        max_retries=2,
        api_key=GROQ_API_KEY
    )
