#ai/src/agents/qa_automation/tools/results_formatter_tool.py
"""
Results formatter tool that formats test execution results into readable reports.
"""

from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from typing import List, Dict, Any
from datetime import datetime
import json


# -------------------------
# INPUT MODELS
# -------------------------

class ResultsFormatterInput(BaseModel):
    test_results: List[Dict[str, Any]] = Field(..., description="List of test execution results")
    test_case_info: Dict[str, Any] = Field(..., description="Original test case information")
    url: str = Field(..., description="URL that was tested")


# -------------------------
# IMPLEMENTATION
# -------------------------

def format_test_results(test_results: List[Dict[str, Any]], test_case_info: Dict[str, Any], url: str) -> str:
    """
    Format test execution results into a readable markdown report.
    
    Args:
        test_results: List of test step results with action, status, details
        test_case_info: Original test case information
        url: URL that was tested
    
    Returns:
        Formatted markdown report
    """
    
    # Calculate summary statistics
    total_steps = len(test_results)
    passed_steps = sum(1 for r in test_results if r.get('status') == 'OK')
    failed_steps = sum(1 for r in test_results if r.get('status') == 'ERROR')
    
    overall_status = "✅ PASSED" if failed_steps == 0 else "❌ FAILED"
    
    # Build the report
    report_lines = [
        "# 🧪 Test Execution Report",
        f"**Generated:** {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",
        f"**URL Tested:** {url}",
        f"**Test Case:** {test_case_info.get('title', 'N/A')} ({test_case_info.get('test_id', 'N/A')})",
        "",
        "## 📊 Summary",
        f"- **Overall Status:** {overall_status}",
        f"- **Total Steps:** {total_steps}",
        f"- **Passed:** ✅ {passed_steps}",
        f"- **Failed:** ❌ {failed_steps}",
        f"- **Success Rate:** {(passed_steps/total_steps*100):.1f}%" if total_steps > 0 else "- **Success Rate:** N/A",
        "",
        "## 📝 Test Case Details",
        f"**Description:** {test_case_info.get('description', 'N/A')}",
        f"**Priority:** {test_case_info.get('priority', 'N/A')}",
        f"**Tags:** {', '.join(test_case_info.get('tags', []))}",
        f"**Expected Result:** {test_case_info.get('expected_result', 'N/A')}",
        "",
        "## 🔍 Step-by-Step Results",
        ""
    ]
    
    # Add detailed step results
    for i, result in enumerate(test_results, 1):
        status_icon = "✅" if result.get('status') == 'OK' else "❌"
        action = result.get('action', 'unknown')
        status = result.get('status', 'UNKNOWN')
        
        report_lines.append(f"### Step {i}: {action.upper()}")
        report_lines.append(f"**Status:** {status_icon} {status}")
        
        # Add error details if present
        if result.get('details') and result.get('status') == 'ERROR':
            report_lines.append(f"**Error:** `{result['details']}`")
            
            # Add suggestions based on error type
            error_msg = result['details'].lower()
            if 'timeout' in error_msg or 'not found' in error_msg:
                report_lines.append("💡 **Suggestion:** Element may not be present or selector may be incorrect. Try:")
                report_lines.append("  - Increasing wait timeout")
                report_lines.append("  - Verifying the element selector")
                report_lines.append("  - Checking if element is in an iframe")
            elif 'click' in error_msg:
                report_lines.append("💡 **Suggestion:** Element may not be clickable. Try:")
                report_lines.append("  - Waiting for element to be visible and enabled")
                report_lines.append("  - Scrolling element into view")
                report_lines.append("  - Using JavaScript click as fallback")
        
        report_lines.append("")
    
    # Add conclusion
    report_lines.extend([
        "## 🎯 Conclusion",
        ""
    ])
    
    if failed_steps == 0:
        report_lines.append("✅ **All test steps executed successfully!** The application behaved as expected.")
    else:
        report_lines.append(f"❌ **Test failed with {failed_steps} error(s).** Review the step details above for specific failure information.")
        report_lines.append("")
        report_lines.append("### Recommended Next Steps:")
        report_lines.append("1. Review failed step error messages")
        report_lines.append("2. Verify element selectors are correct")
        report_lines.append("3. Check if page structure has changed")
        report_lines.append("4. Ensure proper wait conditions are set")
        report_lines.append("5. Re-run the test after fixes")
    
    return "\n".join(report_lines)


# -------------------------
# TOOL WRAPPER
# -------------------------

def results_formatter_handler(test_results: List[Dict[str, Any]], test_case_info: Dict[str, Any], url: str) -> str:
    """Handler for the results formatter tool"""
    return format_test_results(
        test_results=test_results,
        test_case_info=test_case_info,
        url=url
    )


# -------------------------
# STRUCTURED TOOL
# -------------------------

results_formatter_tool = StructuredTool(
    name="format_test_results",
    description="Format test execution results into a comprehensive, readable markdown report with summary, step details, and actionable suggestions.",
    func=results_formatter_handler,
    args_schema=ResultsFormatterInput,
)
