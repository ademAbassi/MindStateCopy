# ai/src/agents/qa_automation/services/state_extractor_v2.py
"""
State extraction service for QA automation agent v2 (MCP-based).

Parses v2 agent responses to extract structured data like test cases and test results.
Similar to v1 but adapted for MCP agent's natural language outputs with JSON markers.
"""

import json
import re
from typing import Optional, Dict, List, Any
import logging

log = logging.getLogger(__name__)


def extract_test_cases_v2(response: str) -> Optional[List[Dict[str, Any]]]:
    """
    Extract test cases from v2 agent response.
    
    The v2 agent outputs JSON blocks with markers like:
    --- TEST CASES JSON ---
    { "test_cases": [...] }
    --- END TEST CASES JSON ---
    
    Args:
        response: The agent's text response
        
    Returns:
        List of test case dictionaries if found, None otherwise
    """
    try:
        # Method 1: Look for "--- TEST CASES JSON ---" marker
        if "--- TEST CASES JSON ---" in response:
            log.info("🔍 Found TEST CASES JSON marker in response")
            parts = response.split("--- TEST CASES JSON ---")
            if len(parts) > 1:
                json_section = parts[1]
                
                # Find end marker
                if "--- END TEST CASES JSON ---" in json_section:
                    json_str = json_section.split("--- END TEST CASES JSON ---")[0].strip()
                else:
                    # Try to extract until next section or end
                    json_str = json_section.strip()
                
                log.debug(f"Extracted JSON section, length: {len(json_str)} chars")
                
                # Remove code block wrapper if present
                if json_str.startswith("```json"):
                    json_str = json_str[7:]
                    if "```" in json_str:
                        json_str = json_str[:json_str.find("```")]
                    json_str = json_str.strip()
                elif json_str.startswith("```"):
                    json_str = json_str[3:]
                    if "```" in json_str:
                        json_str = json_str[:json_str.find("```")]
                    json_str = json_str.strip()
                
                # Parse JSON
                try:
                    data = json.loads(json_str)
                    if "test_cases" in data and isinstance(data["test_cases"], list):
                        log.info(f"✅ Extracted {len(data['test_cases'])} test cases from TEST CASES JSON")
                        return data["test_cases"]
                    else:
                        log.warning(f"⚠️ TEST CASES JSON found but no test_cases field")
                except json.JSONDecodeError as e:
                    log.warning(f"⚠️ Failed to parse TEST CASES JSON: {e}")
        
        # Method 2: Look for general JSON code blocks
        log.debug("Attempting fallback: JSON code blocks")
        json_blocks = re.findall(r'```json\s*(\\{.*?\\})\s*```', response, re.DOTALL)
        for idx, block in enumerate(json_blocks):
            try:
                data = json.loads(block)
                if "test_cases" in data and isinstance(data["test_cases"], list):
                    log.info(f"✅ Extracted {len(data['test_cases'])} test cases from JSON block #{idx+1}")
                    return data["test_cases"]
            except json.JSONDecodeError:
                continue
        
        # Method 3: Parse markdown-formatted test cases (fallback)
        log.debug("Attempting fallback: Markdown parsing")
        test_case_pattern = r'\[([TC]\w+)\]\s+(.+?)\s+\(Priority:\s+(\w+)\)'
        matches = re.findall(test_case_pattern, response, re.IGNORECASE)
        
        if matches:
            test_cases = []
            for test_id, title, priority in matches:
                # Extract section for this test case
                tc_start = response.find(f'[{test_id}]')
                next_tc = re.search(r'\n\s*\[TC\w+\]', response[tc_start + 10:])
                tc_section = response[tc_start:tc_start + 10 + next_tc.start()] if next_tc else response[tc_start:]
                
                # Extract description
                description = ""
                desc_match = re.search(r'Description:\s+(.+?)(?:\n\s*Steps:|$)', tc_section, re.DOTALL)
                if desc_match:
                    description = desc_match.group(1).strip()
                
                # Extract steps
                steps = []
                steps_match = re.search(r'Steps:\s*\n((?:\s+\d+\..+\n?)+)', tc_section)
                if steps_match:
                    steps_text = steps_match.group(1)
                    steps = [s.strip() for s in re.findall(r'\d+\.\s+(.+)', steps_text)]
                
                # Extract expected result
                expected = ""
                expected_match = re.search(r'Expected Result:\s+(.+?)(?:\n\s*Tags:|$)', tc_section, re.DOTALL)
                if expected_match:
                    expected = expected_match.group(1).strip()
                
                # Extract tags
                tags = []
                tags_match = re.search(r'Tags:\s+\[(.+?)\]', tc_section)
                if tags_match:
                    tags = [t.strip() for t in tags_match.group(1).split(',')]
                
                test_case = {
                    "test_id": test_id,
                    "title": title.strip().rstrip('*').strip(),
                    "description": description,
                    "steps": steps,
                    "expected_result": expected,
                    "priority": priority.lower() if priority else "medium",
                    "tags": tags
                }
                test_cases.append(test_case)
            
            if test_cases:
                log.info(f"✅ Extracted {len(test_cases)} test cases from markdown format")
                return test_cases
        
        log.debug("No test cases found in v2 response")
        return None
        
    except Exception as e:
        log.error(f"Error extracting test cases from v2 response: {e}", exc_info=True)
        return None


def extract_test_results_v2(response: str) -> Optional[List[Dict[str, Any]]]:
    """
    Args:
        response: The agent's text response

    Returns:
        List with single test result dictionary or None
    """
    try:
        # Check if this is a test execution report
        if "Test Execution Report" not in response:
            log.debug("No test execution report found")
            return None

        # Extract test ID if present (optional - format: [TC001])
        test_id_match = re.search(r'\[([TC]\w+)\]', response)
        test_id = test_id_match.group(1) if test_id_match else "TEST_001"

        # Extract title from "Test Execution Report: [TC001] Title" or "Test Execution Report: Title"
        title_match = re.search(r'Test Execution Report:\s*(?:\[[TC]\w+\]\s*)?(.+?)(?:\n|$)', response)
        title = title_match.group(1).strip() if title_match else "Test Execution"

        # Determine status (passed or failed)
        status = "unknown"
        if re.search(r'Test Result:.*?✅.*?PASSED', response, re.IGNORECASE):
            status = "passed"
        elif re.search(r'Test Result:.*?❌.*?FAILED', response, re.IGNORECASE):
            status = "failed"

        # Extract all steps - handles BOTH formats:
        # Format 1: "   - Result: ..." (current format with dash)
        # Format 2: "   Result: ..." (old format without dash)
        steps = []
        step_pattern = r'(✅|❌)\s+Step\s+(\d+):\s+(.+?)(?:\n\s*-?\s*Result:\s*(.+?))?(?=\n(?:✅|❌|\*?\*?Test Result|$))'

        for step_match in re.finditer(step_pattern, response, re.DOTALL):
            emoji = step_match.group(1)
            step_num = int(step_match.group(2))
            action = step_match.group(3).strip()
            result = step_match.group(4).strip() if step_match.group(4) else ""

            steps.append({
                "step_number": step_num,
                "action": action,
                "status": "passed" if emoji == "✅" else "failed",
                "result": result
            })

        if not steps:
            log.debug("No steps found in report")
            return None

        # Count passed/failed steps
        passed_steps = sum(1 for s in steps if s["status"] == "passed")
        failed_steps = sum(1 for s in steps if s["status"] == "failed")

        # Extract final message (text after "Test Result: ✅ PASSED - ")
        message = ""
        message_match = re.search(r'\*?\*?Test Result:.*?(?:✅|❌).*?(?:PASSED|FAILED)\s*-?\s*(.+?)(?:\n|$)', response,
                                  re.DOTALL)
        if message_match:
            message = message_match.group(1).strip()

        # Build result object
        test_result = {
            "test_id": test_id,
            "title": title,
            "status": status,
            "executed_steps": steps,
            "total_steps": len(steps),
            "passed_steps": passed_steps,
            "failed_steps": failed_steps,
            "message": message,
            "error": message if status == "failed" else None
        }

        log.info(f"✅ Extracted test result: {test_id} - {status}")
        return [test_result]

    except Exception as e:
        log.error(f"Error extracting test results: {e}", exc_info=True)
        return None

def update_session_state_v2(
        session_data: Dict[str, Any],
        response: Optional[str] = None
) -> Dict[str, Any]:
    """
    Update v2 session state with extracted data from agent response.
    
    Args:
        session_data: Current session data dictionary
        response: Agent's text response
        
    Returns:
        Updated session data dictionary
    """
    if response:
        # Extract test cases from response
        extracted_test_cases = extract_test_cases_v2(response)
        if extracted_test_cases is not None:
            session_data["test_cases"] = extracted_test_cases
            log.info(f"Updated v2 session with {len(extracted_test_cases)} test cases")
        
        # Extract test results from response
        extracted_test_results = extract_test_results_v2(response)
        if extracted_test_results is not None:
            session_data["test_results"] = extracted_test_results
            log.info(f"Updated v2 session with {len(extracted_test_results)} test results")
    
    return session_data
