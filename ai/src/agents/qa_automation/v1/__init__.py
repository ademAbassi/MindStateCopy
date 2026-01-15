# ai/src/agents/qa_automation/v1/__init__.py
"""
QA Agent v1 - Selenium-Based Implementation

This version uses traditional Selenium WebDriver with custom LangChain tools.
"""

from .agent.llm_agent import create_qa_agent, run_agent
from .api.routes.qa_routes import router

__all__ = ["create_qa_agent", "run_agent", "router"]
