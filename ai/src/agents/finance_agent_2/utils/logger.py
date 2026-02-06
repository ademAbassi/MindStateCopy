# ai/src/agents/finance_agent2/utils/logger.py
import logging
import sys


def setup_logger():
    """Configure a global application logger."""
    logger = logging.getLogger("finance_agent2")
    log_level = getattr(logging, "INFO", logging.INFO)

    # Avoid duplicate handlers during re-import
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        formatter = logging.Formatter(
            "%(asctime)s [%(levelname)s] [%(name)s] %(message)s"
        )
        handler.setFormatter(formatter)
        logger.addHandler(handler)
        logger.setLevel(log_level)
        logger.propagate = False  # Prevent duplicate logs

    return logger


# Single shared instance
log = setup_logger()
