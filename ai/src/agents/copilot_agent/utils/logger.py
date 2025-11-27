# ai/src/agents/recruiter/utils/logger.py
import logging
import sys


def setup_logger():
    """Configure a global application logger."""
    logger = logging.getLogger("doc_insight")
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

    return logger


# Single shared instance
log = setup_logger()
