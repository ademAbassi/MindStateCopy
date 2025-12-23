"""
Enhanced Results Formatter Tool - Provides detailed test execution reports
with comprehensive analysis per test case.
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
# HELPER FUNCTIONS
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
        "errors": None,
        "exception": None,
        "traceback": None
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

    # Extract exception
    exception_match = re.search(r'Exception:\s*(.+?)(?:\n|$)', execution_result)
    if exception_match:
        result["exception"] = exception_match.group(1).strip()

    # Extract traceback
    traceback_match = re.search(r'Traceback:\s*(.*?)(?:\n---|\Z)', execution_result, re.DOTALL)
    if traceback_match:
        result["traceback"] = traceback_match.group(1).strip()

    return result


def parse_step_results(output: str) -> List[Dict[str, Any]]:
    """
    Parse output to extract individual step results.

    Args:
        output: Raw execution output

    Returns:
        List of step result dictionaries
    """
    step_results = []
    lines = output.split('\n') if output else []

    current_step = None
    for line in lines:
        line = line.strip()
        if not line:
            continue

        # Detect step indicators
        step_keywords = ['step', 'navigating to', 'entering', 'clicking', 'verifying',
                        'filling', 'submitting', 'waiting for', 'checking', 'validating']

        is_step_line = any(keyword in line.lower() for keyword in step_keywords)

        if is_step_line or line.startswith('Starting test:'):
            if current_step and current_step['description']:
                step_results.append(current_step)

            # Determine status from line
            status = 'PASSED' if '✅' in line else ('FAILED' if '❌' in line else 'IN_PROGRESS')

            current_step = {
                'description': line.replace('✅', '').replace('❌', '').strip(),
                'status': status,
                'details': []
            }
        elif current_step:
            # Add details to current step
            if line and not line.startswith('---'):
                current_step['details'].append(line)

    # Add last step
    if current_step and current_step['description']:
        step_results.append(current_step)

    return step_results


def extract_inputs_outputs(output: str, test_case_info: Dict[str, Any]) -> Dict[str, Any]:
    """
    Extract input values and output results from execution output.

    Args:
        output: Raw execution output
        test_case_info: Test case information

    Returns:
        Dictionary with inputs and outputs
    """
    inputs = {}
    outputs = {}

    lines = output.split('\n') if output else []

    for line in lines:
        line_lower = line.lower()

        # Extract inputs (things being entered/filled)
        input_keywords = ['entered', 'input', 'filled', 'typed', 'set', 'selected']
        if any(keyword in line_lower for keyword in input_keywords):
            # Try to extract field name and value
            if ':' in line:
                parts = line.split(':', 1)
                if len(parts) == 2:
                    field_name = parts[0].strip().replace('✅', '').replace('❌', '').replace('Step', '').strip()
                    value = parts[1].strip()
                    if field_name and value:
                        inputs[field_name] = value

        # Extract outputs (things being verified/displayed)
        output_keywords = ['verified', 'found', 'displayed', 'result', 'message', 'text', 'value is']
        if any(keyword in line_lower for keyword in output_keywords):
            if ':' in line:
                parts = line.split(':', 1)
                if len(parts) == 2:
                    output_name = parts[0].strip().replace('✅', '').replace('❌', '').replace('Step', '').strip()
                    value = parts[1].strip()
                    if output_name and value:
                        outputs[output_name] = value

    # If no inputs found, extract from test case steps
    if not inputs:
        for step in test_case_info.get('steps', []):
            step_lower = step.lower()
            if any(keyword in step_lower for keyword in ['enter', 'input', 'fill', 'type']):
                inputs['Test Step'] = step

    return {
        'inputs': inputs if inputs else {'info': 'No specific inputs captured (see test steps)'},
        'outputs': outputs if outputs else {'info': 'No specific outputs captured (see execution output)'}
    }


def generate_notes_and_recommendations(parsed_result: Dict[str, Any],
                                      test_case_info: Dict[str, Any],
                                      step_results: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Generate notes explaining what happened and recommendations for improvement.

    Args:
        parsed_result: Parsed execution result
        test_case_info: Test case information
        step_results: Individual step results

    Returns:
        Dictionary with notes and recommendations
    """
    notes = []
    recommendations = []

    if parsed_result["success"]:
        # Success notes
        total_steps = len(step_results) if step_results else len(test_case_info.get('steps', []))

        if step_results:
            passed_count = sum(1 for s in step_results if s['status'] == 'PASSED')
            notes.append(f"✅ Test completed successfully with {passed_count}/{total_steps} steps passing.")
        else:
            notes.append(f"✅ Test completed successfully. All validation checks passed.")

        # Check for warnings
        if parsed_result.get("errors") and parsed_result.get("errors").strip():
            notes.append("⚠️ Some warnings were generated during execution (non-critical).")

        # Identify what worked well
        if step_results:
            for step in step_results:
                if 'login' in step['description'].lower() or 'authentication' in step['description'].lower():
                    notes.append("✅ Authentication/login flow executed successfully.")
                    break

        # Success recommendations
        recommendations.extend([
            "Test is stable and passing - ready for CI/CD integration",
            "Consider adding edge case scenarios (invalid inputs, boundary conditions)",
            "Add performance assertions if applicable (page load time, response time)",
            "Document test data requirements for future maintenance"
        ])

    else:
        # Failure analysis
        errors = parsed_result.get("errors", "")
        exception = parsed_result.get("exception", "")
        combined_error = f"{errors} {exception}".lower()

        # Determine root cause category
        if 'timeout' in combined_error:
            notes.append("❌ Test failed due to TIMEOUT - Element(s) took too long to appear or become interactable.")
            notes.append("🔍 Root Cause: Dynamic content loading slower than expected or element not appearing at all.")
            recommendations.extend([
                "Increase WebDriverWait timeout from 30s to 60s for slow-loading pages",
                "Add explicit waits after page navigation: time.sleep(2-3) for stability",
                "Check if page uses lazy loading - scroll to trigger element rendering",
                "Verify network conditions and page load performance",
                "Use wait.until(EC.presence_of_element_located()) before interactions"
            ])

        elif 'no such element' in combined_error or 'unable to locate' in combined_error or 'not found' in combined_error:
            notes.append("❌ Test failed because ELEMENT WAS NOT FOUND on the page.")
            notes.append("🔍 Root Cause: Element selector is incorrect, element is hidden, or page structure changed.")
            recommendations.extend([
                "Verify selector using browser DevTools (F12) - right-click element > Copy > Copy selector",
                "Check if element is inside an iframe: driver.switch_to.frame(iframe_element)",
                "Ensure element is not hidden by CSS (display:none, visibility:hidden, opacity:0)",
                "Wait for page to fully load: wait.until(EC.presence_of_element_located())",
                "Use more robust selectors: ID > name > CSS class > XPath (in order of preference)",
                "Check if element ID/classes are dynamically generated (random names)"
            ])

        elif 'not clickable' in combined_error or 'element click intercepted' in combined_error:
            notes.append("❌ Test failed because an ELEMENT COULD NOT BE CLICKED.")
            notes.append("🔍 Root Cause: Element is covered by another element (modal, popup, overlay).")
            recommendations.extend([
                "Scroll element into view: driver.execute_script('arguments[0].scrollIntoView(true);', element)",
                "Use JavaScript click as fallback: driver.execute_script('arguments[0].click();', element)",
                "Wait for element to be clickable: wait.until(EC.element_to_be_clickable((By.ID, 'element_id')))",
                "Check for overlapping elements (cookie banners, modals, popups) and close them first",
                "Add small delay after page load: time.sleep(1) before clicking"
            ])

        elif 'stale element' in combined_error:
            notes.append("❌ Test failed due to STALE ELEMENT REFERENCE.")
            notes.append("🔍 Root Cause: DOM was modified after element was located (page refresh, AJAX update).")
            recommendations.extend([
                "Re-locate element before each interaction instead of storing reference",
                "Use lambda functions in waits: wait.until(lambda d: d.find_element(By.ID, 'btn'))",
                "Add wait between finding and interacting: time.sleep(0.5)",
                "Check if page auto-refreshes or uses dynamic content updates",
                "Wrap interactions in retry logic to re-find element on stale reference"
            ])

        elif 'chromedriver' in combined_error or 'chrome binary' in combined_error:
            notes.append("❌ Test failed due to CHROMEDRIVER/CHROME ENVIRONMENT ISSUE.")
            notes.append("🔍 Root Cause: Chrome browser or ChromeDriver not properly configured in Docker.")
            recommendations.extend([
                "Verify Chrome/Chromium is installed: ls /usr/bin/chromium",
                "Verify ChromeDriver is installed: ls /usr/bin/chromedriver",
                "Check ChromeDriver version matches Chrome version: chromedriver --version",
                "Update Dockerfile to install: chromium, chromium-driver, and dependencies",
                "Ensure proper Chrome options: --headless=new, --no-sandbox, --disable-dev-shm-usage"
            ])

        elif 'permission denied' in combined_error or 'access denied' in combined_error:
            notes.append("❌ Test failed due to PERMISSION/ACCESS ISSUE.")
            notes.append("🔍 Root Cause: File system permissions or authentication required.")
            recommendations.extend([
                "Check Docker container file permissions",
                "Verify ChromeDriver has execute permissions: chmod +x /usr/bin/chromedriver",
                "If accessing protected pages, ensure authentication is handled first",
                "Check if page requires login or session cookies"
            ])

        else:
            # Generic failure
            error_preview = exception[:150] if exception else errors[:150] if errors else 'Unknown error'
            notes.append(f"❌ Test failed with error: {error_preview}")
            notes.append("🔍 Root Cause: See error details below for specific information.")
            recommendations.extend([
                "Review full error traceback to identify exact failure point",
                "Check application logs for server-side errors",
                "Verify test data and preconditions are correct",
                "Run test manually in browser to reproduce the issue",
                "Enable debug logging in Selenium: driver.set_log_level('DEBUG')"
            ])

        # Identify failed step
        failed_steps = [s for s in step_results if s['status'] == 'FAILED']
        if failed_steps:
            notes.append(f"📍 Failure occurred at: '{failed_steps[0]['description']}'")

        # Check if partial success
        passed_steps = [s for s in step_results if s['status'] == 'PASSED']
        if passed_steps and failed_steps:
            notes.append(f"ℹ️ {len(passed_steps)} step(s) passed before failure - test partially successful.")

    return {
        'notes': notes,
        'recommendations': recommendations
    }


# -------------------------
# MAIN FORMATTING FUNCTION
# -------------------------

def format_test_results(execution_result: str, test_case_info: Dict[str, Any], url: str) -> str:
    """
    Format test execution results into a comprehensive, detailed markdown report.

    Args:
        execution_result: Raw execution result string
        test_case_info: Original test case information
        url: URL that was tested

    Returns:
        Formatted markdown report with detailed per-test-case analysis
    """

    # Parse the execution result
    parsed_result = parse_execution_result(execution_result)

    # Parse step results
    output = parsed_result.get("output", "")
    step_results = parse_step_results(output)

    # Extract inputs and outputs
    io_data = extract_inputs_outputs(output, test_case_info)

    # Generate notes and recommendations
    notes_recs = generate_notes_and_recommendations(parsed_result, test_case_info, step_results)

    # Determine overall status
    overall_status = "✅ PASSED" if parsed_result["success"] else "❌ FAILED"
    status = parsed_result.get("status", "UNKNOWN")

    # Calculate statistics
    passed_steps = sum(1 for s in step_results if s['status'] == 'PASSED')
    failed_steps = sum(1 for s in step_results if s['status'] == 'FAILED')
    total_steps = len(step_results) if step_results else len(test_case_info.get('steps', []))
    success_rate = (passed_steps / total_steps * 100) if total_steps > 0 else 0

    # Build the detailed report
    report_lines = [
        "# 🧪 Detailed Test Execution Report",
        "",
        f"**Generated:** {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",
        f"**URL Tested:** {url}",
        f"**Test Case ID:** {test_case_info.get('test_id', 'N/A')}",
        f"**Test Title:** {test_case_info.get('title', 'N/A')}",
        "",
        "---",
        "",
        "## 📋 Test Case Information",
        "",
        f"**Description:** {test_case_info.get('description', 'N/A')}",
        f"**Priority:** {test_case_info.get('priority', 'N/A')}",
        f"**Tags:** {', '.join(test_case_info.get('tags', []))}",
        "",
        "**Test Steps:**"
    ]

    # Add original test steps
    for i, step in enumerate(test_case_info.get('steps', []), 1):
        report_lines.append(f"{i}. {step}")

    report_lines.extend([
        "",
        "---",
        "",
        "## 🎯 Test Results Summary",
        "",
        f"### Overall Status: {overall_status}",
        "",
        f"| Metric | Value |",
        f"|--------|-------|",
        f"| **Status Code** | `{status}` |",
        f"| **Total Steps** | {total_steps} |",
        f"| **Passed Steps** | {passed_steps} ✅ |",
        f"| **Failed Steps** | {failed_steps} ❌ |",
        f"| **Success Rate** | {success_rate:.1f}% |",
        "",
        "---",
        "",
        "## 📥 Test Inputs",
        ""
    ])

    # Add inputs
    if io_data['inputs']:
        for key, value in io_data['inputs'].items():
            report_lines.append(f"- **{key}:** `{value}`")
    else:
        report_lines.append("- *No specific inputs captured*")

    report_lines.extend([
        "",
        "## 📤 Actual Output",
        ""
    ])

    # Add outputs
    if io_data['outputs']:
        for key, value in io_data['outputs'].items():
            report_lines.append(f"- **{key}:** `{value}`")
    else:
        report_lines.append("- *No specific outputs captured*")

    report_lines.extend([
        "",
        "## ✨ Expected Output",
        "",
        f"> {test_case_info.get('expected_result', 'N/A')}",
        "",
        "---",
        "",
        "## 📊 Step-by-Step Execution Results",
        ""
    ])

    # Add step-by-step results
    if step_results:
        for i, step in enumerate(step_results, 1):
            status_icon = "✅" if step['status'] == 'PASSED' else ("❌" if step['status'] == 'FAILED' else "⏳")
            report_lines.append(f"### Step {i}: {status_icon} `{step['status']}`")
            report_lines.append(f"**Action:** {step['description']}")

            if step['details']:
                report_lines.append(f"**Details:**")
                for detail in step['details'][:5]:  # Limit to 5 details per step
                    if detail.strip():
                        report_lines.append(f"  - {detail}")

            report_lines.append("")
    else:
        report_lines.append("*No step-by-step details available*")
        report_lines.append("")

    # Add notes section
    report_lines.extend([
        "---",
        "",
        "## 📝 Execution Notes",
        ""
    ])

    if notes_recs['notes']:
        for note in notes_recs['notes']:
            report_lines.append(f"{note}")
            report_lines.append("")
    else:
        report_lines.append("*No specific notes*")
        report_lines.append("")

    # Add full execution output in collapsible section
    report_lines.extend([
        "---",
        "",
        "## 🔍 Full Execution Output",
        "",
        "<details>",
        "<summary>Click to expand full execution log</summary>",
        "",
        "```"
    ])

    if output:
        report_lines.append(output)
    else:
        report_lines.append("*No output captured*")

    report_lines.extend([
        "```",
        "</details>",
        ""
    ])

    # Add error details if present
    if parsed_result.get("errors") or parsed_result.get("exception"):
        report_lines.extend([
            "---",
            "",
            "## ❌ Error Details",
            ""
        ])

        if parsed_result.get("exception"):
            report_lines.extend([
                "**Exception Message:**",
                "```",
                parsed_result["exception"],
                "```",
                ""
            ])

        if parsed_result.get("errors") and parsed_result.get("errors").strip():
            report_lines.extend([
                "**Error Output:**",
                "```",
                parsed_result["errors"],
                "```",
                ""
            ])

        if parsed_result.get("traceback"):
            report_lines.extend([
                "<details>",
                "<summary>View Full Stack Trace</summary>",
                "",
                "```python",
                parsed_result["traceback"],
                "```",
                "</details>",
                ""
            ])

    # Add recommendations
    report_lines.extend([
        "---",
        "",
        "## 💡 Recommendations & Action Items",
        ""
    ])

    if notes_recs['recommendations']:
        for i, rec in enumerate(notes_recs['recommendations'], 1):
            report_lines.append(f"{i}. {rec}")
    else:
        report_lines.append("*No specific recommendations - test is functioning as expected*")

    report_lines.extend([
        "",
        "---",
        "",
        "## 🎯 Conclusion",
        ""
    ])

    # Add conclusion
    if parsed_result["success"]:
        report_lines.extend([
            "✅ **TEST PASSED**",
            "",
            "The test completed successfully and all validation checks passed. The application ",
            "behaved as expected according to the test case requirements.",
            "",
            "**Next Steps:**",
            "- Test is ready for regression testing suite",
            "- Can be integrated into CI/CD pipeline",
            "- Consider expanding test coverage with edge cases"
        ])
    else:
        report_lines.extend([
            "❌ **TEST FAILED**",
            "",
            "The test encountered errors during execution. Review the error details and ",
            "recommendations above to identify and resolve the root cause.",
            "",
            "**Action Required:**",
            "1. Review the error details and root cause analysis",
            "2. Implement recommended fixes",
            "3. Verify fixes in development environment",
            "4. Re-run the test to confirm resolution",
            "5. Update test documentation if needed"
        ])

    return "\n".join(report_lines)


# -------------------------
# TOOL WRAPPER
# -------------------------

def results_formatter_handler(execution_result: str, test_case_info: Dict[str, Any], url: str) -> str:
    """Handler for the enhanced results formatter tool"""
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
    description="Format test execution results into a comprehensive, detailed markdown report with per-test-case analysis including inputs, outputs, expected results, execution notes, root cause analysis, and actionable recommendations.",
    func=results_formatter_handler,
    args_schema=ResultsFormatterInput,
)