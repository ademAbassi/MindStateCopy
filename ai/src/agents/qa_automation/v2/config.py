"""
Configuration for QA Automation v2 - MCP-Based
Chrome is started separately with remote debugging enabled.
MCP only CONNECTS to the browser.
"""

import os
from mcp import StdioServerParameters


class ConfigV2:
    """Configuration for QA Agent v2 (MCP-based)"""

    # LLM
    OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_QA_AGENT_V2")
    MODEL_QA_V2 = "gpt-4o"

    # MCP Server Parameters (Chrome DevTools MCP)
    MCP_SERVER_PARAMS = StdioServerParameters(
        command="npx",
        args=[
            "-y",
            "chrome-devtools-mcp@latest",

            # 🔑 Connect to running Chrome
            "--browser-url=http://127.0.0.1:9222",

            # Good defaults
            "--isolated"
        ],
        env={}
    )


config_v2 = ConfigV2()
