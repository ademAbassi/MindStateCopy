# ai/src/agents/qa_automation/services/tool_callback_handler.py
"""
Simplified callback handler for intercepting tool calls.
"""

from typing import Any, Dict, List, Optional
from uuid import UUID
import logging

from langchain_core.callbacks.base import BaseCallbackHandler

log = logging.getLogger(__name__)


class ToolInterceptionCallbackHandler(BaseCallbackHandler):
    """
    Callback handler that captures tool executions and their results.
    """

    def __init__(self, interceptor):
        """
        Args:
            interceptor: ToolInterceptor instance to send captured data to
        """
        super().__init__()
        self.interceptor = interceptor
        self.current_tool_name = None
        self.current_tool_input = None

    def on_tool_start(
            self,
            serialized: Dict[str, Any],
            input_str: str,
            *,
            run_id: UUID,
            parent_run_id: Optional[UUID] = None,
            tags: Optional[List[str]] = None,
            metadata: Optional[Dict[str, Any]] = None,
            **kwargs: Any,
    ) -> None:
        """Called when a tool starts executing."""
        self.current_tool_name = serialized.get("name", "unknown")

        # Store tool input (can be string or dict)
        if isinstance(input_str, dict):
            self.current_tool_input = input_str
        else:
            self.current_tool_input = {"input": input_str}

        log.debug(f"🔧 Tool started: {self.current_tool_name}")

    def on_tool_end(
            self,
            output: Any,
            *,
            run_id: UUID,
            parent_run_id: Optional[UUID] = None,
            **kwargs: Any,
    ) -> None:
        """Called when a tool finishes executing."""
        if self.current_tool_name:
            log.debug(f"✅ Tool finished: {self.current_tool_name}")

            # Send to interceptor (output can be string or ToolMessage)
            self.interceptor.intercept_tool_call(
                tool_name=self.current_tool_name,
                tool_input=self.current_tool_input or {},
                tool_output=output  # interceptor will handle type conversion
            )

            # Reset
            self.current_tool_name = None
            self.current_tool_input = None

    def on_tool_error(
            self,
            error: Exception,
            *,
            run_id: UUID,
            parent_run_id: Optional[UUID] = None,
            **kwargs: Any,
    ) -> None:
        """Called when a tool encounters an error."""
        log.error(f"❌ Tool error in {self.current_tool_name}: {error}")
        self.current_tool_name = None
        self.current_tool_input = None