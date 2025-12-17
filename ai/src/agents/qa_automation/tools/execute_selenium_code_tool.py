#ai/src/agents/qa_automation/tools/execute_selenium_code_tool.py
"""
Tool to execute generated Selenium Python code and return results.
"""

from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from typing import Dict, Any
import sys
from io import StringIO
import traceback
import os
import json

from ai.src.agents.qa_automation.utils.logger import log


class ExecuteSeleniumCodeInput(BaseModel):
    code: str = Field(..., description="Python/Selenium code to execute")
    test_id: str = Field(default="unknown", description="Test case ID for logging")


def execute_selenium_code(code: str, test_id: str = "unknown") -> Dict[str, Any]:
    """
    Execute Python/Selenium code and capture results.

    Args:
        code: Python code string to execute
        test_id: Test case ID for logging

    Returns:
        Dictionary with execution status, output, and errors
    """
    log.info(f"Start: Executing Selenium code for test case {test_id}")

    # Capture stdout and stderr
    stdout_capture = StringIO()
    stderr_capture = StringIO()
    old_stdout = sys.stdout
    old_stderr = sys.stderr

    try:
        sys.stdout = stdout_capture
        sys.stderr = stderr_capture

        # Create execution namespace with necessary imports and environment info
        exec_namespace = {
            '__name__': '__main__',
            '__builtins__': __builtins__,
            'os': os,  # Make os available for Docker detection
        }

        # Execute the code
        exec(code, exec_namespace)

        # Look for test function and execute it
        test_func = None
        for name, obj in exec_namespace.items():
            if callable(obj) and name.startswith('test_'):
                test_func = obj
                break

        result = None
        if test_func:
            log.info(f"Found test function: {test_func.__name__}")
            result = test_func()
        else:
            log.warning(f"No test function found for test case {test_id}")

        # Restore stdout/stderr
        sys.stdout = old_stdout
        sys.stderr = old_stderr

        output = stdout_capture.getvalue()
        errors = stderr_capture.getvalue()

        # IMPROVED: Check multiple failure indicators
        test_failed = False
        failure_reason = None

        # Check 1: Result dict indicates failure
        if result and isinstance(result, dict):
            status = result.get('status', 'PASSED')
            if status == 'FAILED':
                test_failed = True
                failure_reason = result.get('message', 'Test function returned FAILED status')

        # Check 2: Look for failure indicators in output
        if output:
            output_lower = output.lower()
            if '❌' in output or 'test failed' in output_lower:
                test_failed = True
                if not failure_reason:
                    failure_reason = "Test output indicates failure"

        # Check 3: Stderr contains errors (excluding deprecation warnings)
        if errors:
            error_lines = [line for line in errors.split('\n')
                          if line.strip() and 'deprecationwarning' not in line.lower()
                          and 'warning' not in line.lower()]
            if error_lines:
                test_failed = True
                if not failure_reason:
                    failure_reason = "Errors detected in stderr"

        if test_failed:
            log.error(f"Test {test_id} FAILED: {failure_reason}")
            return {
                "success": False,
                "test_id": test_id,
                "status": "FAILED",
                "output": output,
                "errors": errors if errors else failure_reason,
                "result": str(result) if result is not None else None,
                "failure_reason": failure_reason
            }

        log.info(f"Complete: Selenium code execution successful for test case {test_id}")

        return {
            "success": True,
            "test_id": test_id,
            "status": "PASSED",
            "output": output,
            "errors": errors if errors else None,
            "result": str(result) if result is not None else None
        }

    except SystemExit as e:
        # Restore stdout/stderr
        sys.stdout = old_stdout
        sys.stderr = old_stderr

        output = stdout_capture.getvalue()
        errors = stderr_capture.getvalue()

        log.warning(f"Selenium code called sys.exit({e.code}) for test case {test_id}")

        return {
            "success": e.code == 0 or e.code is None,
            "test_id": test_id,
            "status": "STOPPED_BY_EXIT" if e.code != 0 else "PASSED",
            "output": output,
            "errors": errors,
            "exception": f"SystemExit: {e.code}",
            "traceback": ""
        }

    except BaseException as e:
        # Restore stdout/stderr
        sys.stdout = old_stdout
        sys.stderr = old_stderr

        output = stdout_capture.getvalue()
        errors = stderr_capture.getvalue()

        error_msg = str(e)

        # Check for ChromeDriver-specific errors
        if "status code 127" in error_msg or "ChromeDriver" in error_msg:
            log.error(f"ChromeDriver environment error for test case {test_id}: {error_msg}")
            error_msg = f"ChromeDriver environment issue: {error_msg}. This usually means Chrome/ChromeDriver is not properly installed in the Docker container."
        else:
            log.error(f"Error executing Selenium code for test case {test_id}: {error_msg}")

        return {
            "success": False,
            "test_id": test_id,
            "status": "FAILED",
            "output": output,
            "errors": errors,
            "exception": error_msg,
            "traceback": traceback.format_exc()
        }


def execute_selenium_code_handler(code: str, test_id: str = "unknown") -> str:
    """Handler for the execute selenium code tool"""
    result = execute_selenium_code(code=code, test_id=test_id)

    if result["success"]:
        output_lines = [
            f"✅ Test Execution Completed: {result['test_id']}",
            f"Status: {result['status']}\n",
        ]

        if result.get("output"):
            output_lines.append("--- OUTPUT ---")
            output_lines.append(result["output"])
            output_lines.append("--- END OUTPUT ---\n")

        if result.get("errors"):
            output_lines.append("⚠️ Warnings/Errors:")
            output_lines.append(result["errors"])

        if result.get("result"):
            output_lines.append(f"\nReturn Value: {result['result']}")

        # ADD: Machine-readable JSON for downstream tools
        output_lines.append("\n--- EXECUTION RESULT JSON ---")
        output_lines.append(json.dumps(result, indent=2))
        output_lines.append("--- END JSON ---")

        return "\n".join(output_lines)
    else:
        output_lines = [
            f"❌ Test Execution Failed: {result['test_id']}",
            f"Status: {result['status']}\n",
        ]

        if result.get("output"):
            output_lines.append("--- OUTPUT ---")
            output_lines.append(result["output"])
            output_lines.append("--- END OUTPUT ---\n")

        output_lines.append("--- ERROR ---")
        output_lines.append(f"Exception: {result.get('exception', 'Unknown error')}")

        if result.get("traceback"):
            output_lines.append("\nTraceback:")
            output_lines.append(result["traceback"])

        # Add helpful hints for common errors
        if "ChromeDriver" in result.get("exception", ""):
            output_lines.append("\n💡 HINT: Make sure Docker container has Chrome/ChromeDriver installed.")
            output_lines.append("   Check Dockerfile includes: chromium, chromium-driver, and required libraries.")

        # ADD: Machine-readable JSON for downstream tools
        output_lines.append("\n--- EXECUTION RESULT JSON ---")
        output_lines.append(json.dumps(result, indent=2))
        output_lines.append("--- END JSON ---")

        return "\n".join(output_lines)


execute_selenium_code_tool = StructuredTool(
    name="execute_selenium_code",
    description="Execute generated Selenium Python code and return test results. Use this to run the actual test after generating the code.",
    func=execute_selenium_code_handler,
    args_schema=ExecuteSeleniumCodeInput,
)