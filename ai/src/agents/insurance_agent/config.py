# ai/src/agents/insurance_agent/config.py
import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

# OpenAI Configuration
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_INSURANCE_AGENT") or os.getenv("OPENAI_API_KEY")

# Root path
PROJECT_ROOT = Path(__file__).resolve().parents[3]
