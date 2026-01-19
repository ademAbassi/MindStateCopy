# ai/src/agents/insight_agent/utils/logger.py
"""Logger configuration for the Insight Agent."""

import logging
import sys


def setup_logger(name: str = "insight_agent", level: int = logging.INFO) -> logging.Logger:
    """
    Sets up and returns a configured logger for the Insight Agent.
    
    Args:
        name: Logger name (default: "insight_agent").
        level: Logging level (default: INFO).
    
    Returns:
        Configured logger instance.
    """
    logger = logging.getLogger(name)
    
    # Avoid duplicate handlers during re-import
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        formatter = logging.Formatter(
            "%(asctime)s [%(levelname)s] [%(name)s] %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S"
        )
        handler.setFormatter(formatter)
        logger.addHandler(handler)
        logger.setLevel(level)
        
        # Prevent propagation to root logger
        logger.propagate = False

    return logger


# Single shared instance used throughout the insight_agent module
log = setup_logger()
