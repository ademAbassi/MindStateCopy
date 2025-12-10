# ai/src/agents/qa_automation/services/state_extractor.py
"""
State extraction service for QA automation agent.

Parses agent responses to extract structured data like test cases and Selenium code.
"""

import json
import re
from typing import Optional, Dict, List, Any
import logging

log = logging.getLogger(__name__)


def extract_test_cases(response: str) -> Optional[List[Dict[str, Any]]]:
    """
    Extract test cases from agent response.

    Args:
        response: The agent's text response

    Returns:
        List of test case dictionaries if found, None otherwise
    """
    try:
        # Method 1: Look for "RAW JSON" section that tools output
        if "--- RAW JSON (for downstream tools) ---" in response:
            log.debug("Found RAW JSON marker in response")
            # Extract JSON after this marker
            parts = response.split("--- RAW JSON (for downstream tools) ---")
            if len(parts) > 1:
                json_str = parts[1].strip()

                # Remove any trailing --- markers but preserve the JSON structure
                # Look for the closing brace of the JSON object
                # Find matching braces to get complete JSON
                brace_count = 0
                json_end = -1
                for i, char in enumerate(json_str):
                    if char == '{':
                        brace_count += 1
                    elif char == '}':
                        brace_count -= 1
                        if brace_count == 0:
                            json_end = i + 1
                            break

                if json_end > 0:
                    json_str = json_str[:json_end]

                # Parse JSON
                try:
                    data = json.loads(json_str)

                    # Check if it has test_cases field
                    if "test_cases" in data and isinstance(data["test_cases"], list):
                        log.info(f"✅ Extracted {len(data['test_cases'])} test cases from RAW JSON")
                        return data["test_cases"]
                    else:
                        log.debug(f"RAW JSON found but no test_cases field. Keys: {data.keys()}")
                except json.JSONDecodeError as e:
                    log.warning(f"Failed to parse RAW JSON: {e}. Trying fallback methods.")

        # Method 2: Look for JSON code blocks with test_cases
        json_blocks = re.findall(r'```json\s*(\{.*?\})\s*```', response, re.DOTALL)
        for block in json_blocks:
            try:
                data = json.loads(block)
                if "test_cases" in data and isinstance(data["test_cases"], list):
                    log.info(f"✅ Extracted {len(data['test_cases'])} test cases from JSON block")
                    return data["test_cases"]
            except json.JSONDecodeError:
                continue

        # Method 3: Parse markdown-formatted test cases (fallback)
        # Pattern: [TC001] Title (Priority: high) or just [TC001] Title** (Priority: high)
        test_case_pattern = r'\[([TC]\w+)\]\s+(.+?)(?:\*\*)?\s+\(Priority:\s+(\w+)\)'
        matches = re.findall(test_case_pattern, response, re.IGNORECASE)

        if matches:
            log.debug(f"Found {len(matches)} test cases in markdown format")
            test_cases = []
            for test_id, title, priority in matches:
                # Try to extract steps for this test case
                # Look for "Steps:" followed by list items
                tc_section = response[response.find(f'[{test_id}]'):]
                # Limit section to next test case or end
                next_tc = re.search(r'\n\s*\[TC\w+\]', tc_section[10:])
                if next_tc:
                    tc_section = tc_section[:next_tc.start() + 10]

                steps = []
                # Try numbered list first
                steps_match = re.search(r'Steps:\s*\n((?:\s+[-\d]+\..+\n?)+)', tc_section)
                if steps_match:
                    steps_text = steps_match.group(1)
                    steps = [s.strip() for s in re.findall(r'[-\d]+\.\s+(.+)', steps_text)]
                else:
                    # Try bullet list
                    steps_match = re.search(r'Steps:\s*\n((?:\s+[-*]\s+.+\n?)+)', tc_section)
                    if steps_match:
                        steps_text = steps_match.group(1)
                        steps = [s.strip() for s in re.findall(r'[-*]\s+(.+)', steps_text)]

                # Try to extract expected result
                expected = ""
                expected_match = re.search(r'Expected(?:\s+Result)?:\s+(.+?)(?:\n\n|\n\s*[-\d]+\.|\n\s*\[|$)',
                                           tc_section, re.DOTALL)
                if expected_match:
                    expected = expected_match.group(1).strip()

                # Try to extract description
                description = ""
                desc_match = re.search(r'Description:\s+(.+?)(?:\n\s*Steps:|\n\s*Expected|$)', tc_section, re.DOTALL)
                if desc_match:
                    description = desc_match.group(1).strip()

                # Clean up title (remove trailing **)
                title = title.strip().rstrip('*').strip()

                test_case = {
                    "test_id": test_id,
                    "title": title,
                    "description": description,
                    "steps": steps,
                    "expected_result": expected,
                    "priority": priority.lower() if priority else "medium",
                    "tags": []
                }
                test_cases.append(test_case)

            if test_cases:
                log.info(f"✅ Extracted {len(test_cases)} test cases from markdown format")
                # Log details about what was extracted
                for tc in test_cases:
                    log.debug(
                        f"  - {tc['test_id']}: {len(tc['steps'])} steps, description: {bool(tc['description'])}, expected: {bool(tc['expected_result'])}")
                return test_cases

        log.debug("No test cases found in response")
        return None

    except Exception as e:
        log.error(f"Error extracting test cases: {e}", exc_info=True)
        return None


def extract_selenium_code(response: str) -> Optional[str]:
    """
    Extract Selenium code from agent response.

    Args:
        response: The agent's text response

    Returns:
        Selenium code as string if found, None otherwise
    """
    try:
        # Method 1: Look for code in RAW JSON section
        if "--- RAW JSON (for downstream tools) ---" in response:
            log.debug("Checking RAW JSON for selenium code")
            parts = response.split("--- RAW JSON (for downstream tools) ---")
            if len(parts) > 1:
                json_str = parts[1].strip()

                # Find matching braces to get complete JSON
                brace_count = 0
                json_end = -1
                for i, char in enumerate(json_str):
                    if char == '{':
                        brace_count += 1
                    elif char == '}':
                        brace_count -= 1
                        if brace_count == 0:
                            json_end = i + 1
                            break

                if json_end > 0:
                    json_str = json_str[:json_end]

                try:
                    data = json.loads(json_str)
                    # Check if it has code field
                    if "code" in data and isinstance(data["code"], str) and data["code"].strip():
                        log.info("✅ Extracted Selenium code from RAW JSON")
                        return data["code"]
                except json.JSONDecodeError as e:
                    log.debug(f"Could not parse RAW JSON for selenium code: {e}")

        # Method 2: Look for "--- GENERATED CODE ---" section
        if "--- GENERATED CODE ---" in response:
            log.debug("Found GENERATED CODE marker")
            parts = response.split("--- GENERATED CODE ---")
            if len(parts) > 1:
                code_section = parts[1]

                # Find end marker
                if "--- END CODE ---" in code_section:
                    code = code_section.split("--- END CODE ---")[0].strip()
                    log.info("✅ Extracted Selenium code from GENERATED CODE section")
                    return code

        # Method 3: Look for Python code blocks
        code_blocks = re.findall(r'```python\s*(.*?)\s*```', response, re.DOTALL)

        for code in code_blocks:
            # Check if it looks like Selenium code
            if any(keyword in code for keyword in ["selenium", "webdriver", "WebDriver", "driver.find", "driver.get"]):
                log.info("✅ Extracted Selenium code from python code block")
                return code.strip()

        log.debug("No Selenium code found in response")
        return None

    except Exception as e:
        log.error(f"Error extracting Selenium code: {e}", exc_info=True)
        return None


def update_session_state(
        session_data: Dict[str, Any],
        response: Optional[str] = None,
        test_cases: Optional[List[Dict[str, Any]]] = None,
        selenium_code: Optional[str] = None
) -> Dict[str, Any]:
    """
    Update session state with extracted data from agent response or direct values.

    Args:
        session_data: Current session data dictionary
        response: Agent's text response (optional if directly updating)
        test_cases: Direct test cases to update (optional)
        selenium_code: Direct Selenium code to update (optional)

    Returns:
        Updated session data dictionary
    """
    # If response is provided, extract from it
    if response:
        # Extract test cases from response
        extracted_test_cases = extract_test_cases(response)
        if extracted_test_cases is not None:
            session_data["test_cases"] = extracted_test_cases
            log.info(f"Updated session with {len(extracted_test_cases)} test cases from response")

        # Extract Selenium code from response
        extracted_selenium_code = extract_selenium_code(response)
        if extracted_selenium_code is not None:
            session_data["selenium_code"] = extracted_selenium_code
            log.info("Updated session with Selenium code from response")

    # Direct updates override extracted values
    if test_cases is not None:
        session_data["test_cases"] = test_cases
        log.info(f"Updated session with {len(test_cases)} test cases (direct)")

    if selenium_code is not None:
        session_data["selenium_code"] = selenium_code
        log.info("Updated session with Selenium code (direct)")

    return session_data