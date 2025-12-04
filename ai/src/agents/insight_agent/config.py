# ai/src/agents/insight_agent/config.py
import os
from pathlib import Path
from dotenv import load_dotenv


AI_DIR = Path(__file__).resolve().parents[3]   # ==> .../ai
ENV_PATH = AI_DIR / ".env"

load_dotenv(dotenv_path=ENV_PATH)

# On lit d'abord la clé dédiée, puis éventuellement d'autres si tu veux.
OPENAI_API_KEY = (
    os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT")
)

MODEL = os.getenv("INSIGHT_AGENT_MODEL", "gpt-4.1-mini")
DEFAULT_RESULTS = int(os.getenv("INSIGHT_AGENT_RESULTS", "7"))
