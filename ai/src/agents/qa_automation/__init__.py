# ai/src/agents/qa_automation/__init__.py
"""
QA Automation Agent Package

This package contains two versions of the QA Agent:
- v1: Selenium-based implementation with custom LangChain tools
- v2: MCP-based implementation using Chrome DevTools MCP

Import from the specific version you need:
    from ai.src.agents.qa_automation.v1 import router
    from ai.src.agents.qa_automation.v2 import router_v2
"""

# Re-export both versions for backward compatibility
from .v1.api.routes.qa_routes import router
from .v2.api.routes.qa_routes import router

__all__ = ["router", "router"]
