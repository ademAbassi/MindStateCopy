# ai/src/agents/qa_automation/services/tool_interceptor.py
"""
Tool call interceptor to capture structured data during agent execution.
Solves the problem of extracting test cases and Selenium code when they're
not explicitly printed in the agent's response.
"""

import json
import re
from typing import Any, Dict, List, Optional
import logging

log = logging.getLogger(__name__)


class ToolInterceptor:
    """
    Intercepts tool calls and extracts structured data directly from tool results.
    This ensures we capture test cases and Selenium code even when the agent
    doesn't explicitly print them in the final response.
    """

    def __init__(self):
        self.captured_data = {
            "html_content": None,
            "test_cases": None,
            "selenium_code": None,
            "test_results": None,
            "current_url": None,
            "tool_calls": []  # Track all tool calls for debugging
        }

    def reset(self):
        """Reset captured data for new conversation turn"""
        self.captured_data = {
            "html_content": None,
            "test_cases": None,
            "selenium_code": None,
            "test_results": None,
            "current_url": None,
            "tool_calls": []
        }

    def intercept_tool_call(self, tool_name: str, tool_input: Dict[str, Any], tool_output: str):
        """
        Process tool call and extract relevant structured data.

        Args:
            tool_name: Name of the tool that was called
            tool_input: Input arguments passed to the tool
            tool_output: String output returned by the tool
        """
        log.info(f"Intercepting tool call: {tool_name}")

        # Track the tool call
        self.captured_data["tool_calls"].append({
            "tool": tool_name,
            "input": tool_input,
            "timestamp": None  # Could add timestamp if needed
        })

        # Extract URL from tool inputs
        if "url" in tool_input and tool_input["url"]:
            self.captured_data["current_url"] = tool_input["url"]
            log.info(f"Captured URL: {tool_input['url']}")

        # Process based on tool type
        if tool_name == "fetch_rendered_html":
            self._extract_html(tool_output)

        elif tool_name == "generate_test_cases":
            self._extract_test_cases(tool_output)

        elif tool_name == "generate_selenium_code":
            self._extract_selenium_code(tool_output)

        elif tool_name == "execute_selenium_code":
            self._extract_test_results(tool_output)

    def _extract_html(self, tool_output: str):
        """Extract HTML content from fetch_rendered_html tool output"""
        try:
            # Pattern 1: Look for HTML CONTENT markers
            html_match = re.search(
                r'--- HTML CONTENT ---\s*(.*?)\s*--- END HTML CONTENT ---',
                tool_output,
                re.DOTALL
            )

            if html_match:
                html = html_match.group(1).strip()
                if len(html) > 100:  # Ensure substantial content
                    self.captured_data["html_content"] = html
                    log.info(f"Captured HTML content ({len(html)} chars)")
                    return

            # Pattern 2: Look for RAW JSON with html field
            if "--- RAW JSON" in tool_output:
                json_match = re.search(
                    r'--- RAW JSON.*?---\s*(\{.*?\})\s*(?:---|$)',
                    tool_output,
                    re.DOTALL
                )
                if json_match:
                    data = json.loads(json_match.group(1))
                    if "html" in data:
                        self.captured_data["html_content"] = data["html"]
                        log.info(f"Captured HTML from JSON ({len(data['html'])} chars)")

        except Exception as e:
            log.warning(f"Failed to extract HTML: {e}")

    def _extract_test_cases(self, tool_output: str):
        """Extract test cases from generate_test_cases tool output"""
        try:
            # Method 1: Extract from RAW JSON section (most reliable)
            if "--- RAW JSON (for downstream tools) ---" in tool_output:
                json_start = tool_output.find("--- RAW JSON (for downstream tools) ---")
                json_section = tool_output[json_start:]

                # Remove the marker
                json_section = json_section.replace("--- RAW JSON (for downstream tools) ---", "").strip()

                # Find matching braces for complete JSON
                brace_count = 0
                json_end = -1
                for i, char in enumerate(json_section):
                    if char == '{':
                        brace_count += 1
                    elif char == '}':
                        brace_count -= 1
                        if brace_count == 0:
                            json_end = i + 1
                            break

                if json_end > 0:
                    json_str = json_section[:json_end]
                    data = json.loads(json_str)

                    if "test_cases" in data and isinstance(data["test_cases"], list):
                        self.captured_data["test_cases"] = data["test_cases"]
                        log.info(f"✅ Captured {len(data['test_cases'])} test cases from RAW JSON")
                        return

            # Method 2: Look for JSON blocks
            json_blocks = re.findall(r'```json\s*(\{.*?\})\s*```', tool_output, re.DOTALL)
            for block in json_blocks:
                try:
                    data = json.loads(block)
                    if "test_cases" in data and isinstance(data["test_cases"], list):
                        self.captured_data["test_cases"] = data["test_cases"]
                        log.info(f"✅ Captured {len(data['test_cases'])} test cases from JSON block")
                        return
                except json.JSONDecodeError:
                    continue

        except Exception as e:
            log.warning(f"Failed to extract test cases: {e}")

    def _extract_selenium_code(self, tool_output: str):
        """Extract Selenium code from generate_selenium_code tool output"""
        try:
            # Method 1: Extract from RAW JSON
            if "--- RAW JSON (for downstream tools) ---" in tool_output:
                json_start = tool_output.find("--- RAW JSON (for downstream tools) ---")
                json_section = tool_output[json_start:].replace("--- RAW JSON (for downstream tools) ---", "").strip()

                # Find complete JSON
                brace_count = 0
                json_end = -1
                for i, char in enumerate(json_section):
                    if char == '{':
                        brace_count += 1
                    elif char == '}':
                        brace_count -= 1
                        if brace_count == 0:
                            json_end = i + 1
                            break

                if json_end > 0:
                    json_str = json_section[:json_end]
                    data = json.loads(json_str)

                    if "code" in data and isinstance(data["code"], str) and data["code"].strip():
                        self.captured_data["selenium_code"] = data["code"]
                        log.info(f"✅ Captured Selenium code from RAW JSON ({len(data['code'])} chars)")
                        return

            # Method 2: Extract from GENERATED CODE markers
            if "--- GENERATED CODE ---" in tool_output:
                code_start = tool_output.find("--- GENERATED CODE ---")
                code_section = tool_output[code_start:].replace("--- GENERATED CODE ---", "").strip()

                if "--- END CODE ---" in code_section:
                    code = code_section.split("--- END CODE ---")[0].strip()
                    self.captured_data["selenium_code"] = code
                    log.info(f"✅ Captured Selenium code from markers ({len(code)} chars)")
                    return

            # Method 3: Extract from Python code blocks
            code_blocks = re.findall(r'```python\s*(.*?)\s*```', tool_output, re.DOTALL)
            for code in code_blocks:
                if any(kw in code for kw in ["selenium", "webdriver", "WebDriver", "driver.find"]):
                    self.captured_data["selenium_code"] = code.strip()
                    log.info(f"✅ Captured Selenium code from code block ({len(code)} chars)")
                    return

        except Exception as e:
            log.warning(f"Failed to extract Selenium code: {e}")

    def _extract_test_results(self, tool_output: str):
        """Extract test results from execute_selenium_code tool output"""
        try:
            # Look for EXECUTION RESULT JSON section
            if "--- EXECUTION RESULT JSON ---" in tool_output:
                json_start = tool_output.find("--- EXECUTION RESULT JSON ---")
                json_section = tool_output[json_start:].replace("--- EXECUTION RESULT JSON ---", "").strip()

                if "--- END JSON ---" in json_section:
                    json_str = json_section.split("--- END JSON ---")[0].strip()
                    result = json.loads(json_str)

                    # Store as array for consistency with schema
                    self.captured_data["test_results"] = [result]
                    log.info(f"✅ Captured test result: {result.get('status', 'UNKNOWN')}")
                    return

            # Fallback: Parse text output
            if "✅ Test Execution Completed" in tool_output or "❌ Test Execution Failed" in tool_output:
                status = "PASSED" if "✅ Test Execution Completed" in tool_output else "FAILED"

                # Extract test ID
                test_id_match = re.search(r'(?:Completed|Failed):\s+(\w+)', tool_output)
                test_id = test_id_match.group(1) if test_id_match else "unknown"

                self.captured_data["test_results"] = [{
                    "test_id": test_id,
                    "status": status,
                    "success": status == "PASSED",
                    "output": tool_output  # Full output as fallback
                }]
                log.info(f"✅ Captured test result from text: {status}")

        except Exception as e:
            log.warning(f"Failed to extract test results: {e}")

    def get_captured_data(self) -> Dict[str, Any]:
        """Return all captured data"""
        return self.captured_data

    def has_data(self) -> bool:
        """Check if any data was captured"""
        return any([
            self.captured_data["html_content"] is not None,
            self.captured_data["test_cases"] is not None,
            self.captured_data["selenium_code"] is not None,
            self.captured_data["test_results"] is not None,
        ])

    def get_summary(self) -> str:
        """Get summary of captured data for logging"""
        summary_parts = []

        if self.captured_data["html_content"]:
            summary_parts.append(f"HTML ({len(self.captured_data['html_content'])} chars)")

        if self.captured_data["test_cases"]:
            summary_parts.append(f"{len(self.captured_data['test_cases'])} test cases")

        if self.captured_data["selenium_code"]:
            summary_parts.append(f"Selenium code ({len(self.captured_data['selenium_code'])} chars)")

        if self.captured_data["test_results"]:
            summary_parts.append(f"{len(self.captured_data['test_results'])} test results")

        if self.captured_data["current_url"]:
            summary_parts.append(f"URL: {self.captured_data['current_url']}")

        return ", ".join(summary_parts) if summary_parts else "No data captured"


# Global interceptor instance (singleton pattern)
_interceptor = ToolInterceptor()


def get_interceptor() -> ToolInterceptor:
    """Get the global tool interceptor instance"""
    return _interceptor


def reset_interceptor():
    """Reset the global interceptor"""
    _interceptor.reset()