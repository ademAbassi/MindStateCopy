"""
Results formatter tool that formats test execution results into readable reports.
"""

from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional
from datetime import datetime
import json
import re


# -------------------------
# INPUT MODELS
# -------------------------

class ResultsFormatterInput(BaseModel):
    execution_result: str = Field(..., description="Raw execution result from execute_selenium_code tool")
    test_case_info: Dict[str, Any] = Field(..., description="Original test case information")
    url: str = Field(..., description="URL that was tested")


# -------------------------
# IMPLEMENTATION
# -------------------------

def parse_execution_result(execution_result: str) -> Dict[str, Any]:
    """
    Parse the execution result string to extract structured data.

    Args:
        execution_result: Raw output from execute_selenium_code tool

    Returns:
        Parsed result dictionary
    """
    # Try to extract JSON from the result
    json_match = re.search(r'--- EXECUTION RESULT JSON ---\s*(\{.*?\})\s*--- END JSON ---',
                           execution_result, re.DOTALL)

    if json_match:
        try:
            return json.loads(json_match.group(1))
        except json.JSONDecodeError:
            pass

    # Fallback: parse manually
    result = {
        "success": "✅ Test Execution Completed" in execution_result,
        "status": "UNKNOWN",
        "output": "",
        "errors": None
    }

    # Extract status
    status_match = re.search(r'Status:\s*(\w+)', execution_result)
    if status_match:
        result["status"] = status_match.group(1)

    # Extract output
    output_match = re.search(r'--- OUTPUT ---\s*(.*?)\s*--- END OUTPUT ---',
                             execution_result, re.DOTALL)
    if output_match:
        result["output"] = output_match.group(1)

    # Extract errors
    error_match = re.search(r'--- ERROR ---\s*(.*?)(?:\n---|\Z)',
                            execution_result, re.DOTALL)
    if error_match:
        result["errors"] = error_match.group(1).strip()

    return result


def format_test_results(execution_result: str, test_case_info: Dict[str, Any], url: str) -> str:
    """
    Format test execution results into a readable markdown report.

    Args:
        execution_result: Raw execution result string
        test_case_info: Original test case information
        url: URL that was tested

    Returns:
        Formatted markdown report
    """

    # Parse the execution result
    parsed_result = parse_execution_result(execution_result)

    # Determine overall status
    overall_status = "✅ PASSED" if parsed_result["success"] else "❌ FAILED"
    status = parsed_result.get("status", "UNKNOWN")

    # Parse output for step information
    output = parsed_result.get("output", "")
    output_lines = output.split('\n') if output else []

    # Count passed/failed steps from output
    passed_steps = sum(1 for line in output_lines if '✅' in line)
    failed_steps = sum(1 for line in output_lines if '❌' in line)
    total_steps = max(passed_steps + failed_steps, 1)

    # Build the report
    report_lines = [
        "# 🧪 Test Execution Report",
        f"**Generated:** {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",
        f"**URL Tested:** {url}",
        f"**Test Case:** {test_case_info.get('title', 'N/A')} ({test_case_info.get('test_id', 'N/A')})",
        "",
        "## 📊 Summary",
        f"- **Overall Status:** {overall_status}",
        f"- **Execution Status:** {status}",
        f"- **Steps with ✅:** {passed_steps}",
        f"- **Steps with ❌:** {failed_steps}",
        f"- **Success Rate:** {(passed_steps / total_steps * 100):.1f}%" if total_steps > 0 else "- **Success Rate:** 0.0%",
        "",
        "## 📝 Test Case Details",
        f"**Description:** {test_case_info.get('description', 'N/A')}",
        f"**Priority:** {test_case_info.get('priority', 'N/A')}",
        f"**Tags:** {', '.join(test_case_info.get('tags', []))}",
        f"**Expected Result:** {test_case_info.get('expected_result', 'N/A')}",
        "",
        "## 🔍 Execution Output",
        ""
    ]

    # Add the actual output
    if output:
        report_lines.append("```")
        report_lines.append(output)
        report_lines.append("```")
        report_lines.append("")
    else:
        report_lines.append("*No output captured*")
        report_lines.append("")

    # Add error details if present
    if parsed_result.get("errors"):
        report_lines.extend([
            "## ❌ Error Details",
            "",
            "```",
            parsed_result["errors"],
            "```",
            ""
        ])

        # Add suggestions based on error type
        error_msg = parsed_result["errors"].lower()
        if 'timeout' in error_msg or 'not found' in error_msg:
            report_lines.extend([
                "### 💡 Suggestions",
                "- Increase wait timeout",
                "- Verify the element selector is correct",
                "- Check if element is in an iframe",
                "- Ensure the page has fully loaded",
                ""
            ])
        elif 'click' in error_msg:
            report_lines.extend([
                "### 💡 Suggestions",
                "- Wait for element to be visible and enabled",
                "- Scroll element into view",
                "- Use JavaScript click as fallback",
                "- Check if element is overlapped by another element",
                ""
            ])
        elif 'chromedriver' in error_msg or 'status code 127' in error_msg:
            report_lines.extend([
                "### 💡 Suggestions",
                "- Verify Chrome/ChromeDriver is installed in Docker container",
                "- Check CHROMEDRIVER_PATH environment variable",
                "- Rebuild Docker image with updated Dockerfile",
                ""
            ])

    # Add conclusion
    report_lines.extend([
        "## 🎯 Conclusion",
        ""
    ])

    if parsed_result["success"]:
        report_lines.append("✅ **Test executed successfully!** The application behaved as expected.")
    else:
        report_lines.append(f"❌ **Test failed.** Review the execution output and error details above.")
        report_lines.append("")
        report_lines.append("### Recommended Next Steps:")
        report_lines.append("1. Review the execution output for specific failure points")
        report_lines.append("2. Check error messages for root cause")
        report_lines.append("3. Verify element selectors are correct")
        report_lines.append("4. Ensure proper wait conditions are set")
        report_lines.append("5. Re-run the test after fixes")

    return "\n".join(report_lines)


# -------------------------
# TOOL WRAPPER
# -------------------------

def results_formatter_handler(execution_result: str, test_case_info: Dict[str, Any], url: str) -> str:
    """Handler for the results formatter tool"""
    return format_test_results(
        execution_result=execution_result,
        test_case_info=test_case_info,
        url=url
    )


# -------------------------
# STRUCTURED TOOL
# -------------------------

results_formatter_tool = StructuredTool(
    name="format_test_results",
    description="Format test execution results into a comprehensive, readable markdown report. Takes the raw execution result string from execute_selenium_code and formats it with summary, output, and actionable suggestions.",
    func=results_formatter_handler,
    args_schema=ResultsFormatterInput,
)