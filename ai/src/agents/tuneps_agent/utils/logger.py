# ai/src/agents/tuneps_agent/utils/logger.py
import logging

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)

log = logging.getLogger("tuneps_agent")
