# ai/src/agents/qa_automation/v1/agent/openai_client.py
from langchain_openai import ChatOpenAI
from dotenv import load_dotenv
import os

load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_QA_AGENT")
MODEL_QA = "gpt-4.1-mini"



llm = ChatOpenAI(
    model=MODEL_QA,
    api_key=OPENAI_API_KEY,
    temperature=0
)
