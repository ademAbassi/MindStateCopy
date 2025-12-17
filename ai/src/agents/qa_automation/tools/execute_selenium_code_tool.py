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
        
        # Create execution namespace
        exec_namespace = {
            '__name__': '__main__',
            '__builtins__': __builtins__,
        }
        
        # Execute the code
        exec(code, exec_namespace)
        
        # Look for test function and execute it
        # Convention: function name is test_<test_id> or any function starting with test_
        test_func = None
        for name, obj in exec_namespace.items():
            if callable(obj) and name.startswith('test_'):
                test_func = obj
                break
        
        result = None
        if test_func:
            log.info(f"Found test function: {test_func.__name__}")
            result = test_func()
        
        # Restore stdout/stderr
        sys.stdout = old_stdout
        sys.stderr = old_stderr
        
        output = stdout_capture.getvalue()
        errors = stderr_capture.getvalue()
        
        log.info(f"Complete: Selenium code execution successful for test case {test_id}")
        
        return {
            "success": True,
            "test_id": test_id,
            "status": "PASSED" if not errors else "PASSED_WITH_WARNINGS",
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
        
        log.error(f"Error executing Selenium code for test case {test_id}: {str(e)}")
        
        return {
            "success": False,
            "test_id": test_id,
            "status": "FAILED",
            "output": output,
            "errors": errors,
            "exception": str(e),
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
            
        return "\n".join(output_lines)


execute_selenium_code_tool = StructuredTool(
    name="execute_selenium_code",
    description="Execute generated Selenium Python code and return test results. Use this to run the actual test after generating the code.",
    func=execute_selenium_code_handler,
    args_schema=ExecuteSeleniumCodeInput,
)
