#ai/src/agents/qa_automation/config_v2.py
"""
Configuration for QA Automation v2 - MCP-Based

This configuration is specific to the v2 agent that uses Chrome DevTools MCP
"""
import os
from mcp import StdioServerParameters


class ConfigV2:
    """Configuration for QA Agent v2 (MCP-based)"""

    # OpenAI Configuration
    OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_QA_AGENT_V2")
    MODEL_QA_V2 = "gpt-4o"

    # MCP Server Parameters for Chrome DevTools
    # Based on official chrome-devtools-mcp documentation
    MCP_SERVER_PARAMS = StdioServerParameters(
        command="npx",
        args=["-y", "chrome-devtools-mcp@latest", "--isolated"],
        env={
            "PUPPETEER_EXECUTABLE_PATH": "/usr/bin/chromium",
            "PUPPETEER_SKIP_CHROMIUM_DOWNLOAD": "true"
        }
    )


config_v2 = ConfigV2()
