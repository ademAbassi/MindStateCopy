# ai/src/agents/finance_agent2/prompt.py
from pathlib import Path

# Load agent behavioral specification from AGENT.md
AGENT_MD_PATH = Path(__file__).parent / "AGENT.md"
SYSTEM_PROMPT = AGENT_MD_PATH.read_text(encoding="utf-8")
