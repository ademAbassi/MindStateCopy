# ai/src/agents/qa_automation/v2/__init__.py
"""
QA Agent v2 - MCP-Based Implementation

This version uses Chrome DevTools MCP (Model Context Protocol) for direct browser control.
Compatible with the official chrome-devtools-mcp server.
"""

from .agent.mcp_agent import create_qa_agent_v2, run_agent_v2
from .api.routes.qa_routes import router

__all__ = ["create_qa_agent_v2", "run_agent_v2", "router"]
