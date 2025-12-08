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
            # Extract JSON after this marker
            parts = response.split("--- RAW JSON (for downstream tools) ---")
            if len(parts) > 1:
                json_str = parts[1].strip()
                
                # Find the end of JSON (look for next --- or end of string)
                if "---" in json_str:
                    json_str = json_str.split("---")[0].strip()
                
                # Parse JSON
                data = json.loads(json_str)
                
                # Check if it has test_cases field
                if "test_cases" in data and isinstance(data["test_cases"], list):
                    log.info(f"Extracted {len(data['test_cases'])} test cases from RAW JSON")
                    return data["test_cases"]
        
        # Method 2: Look for JSON code blocks with test_cases
        json_blocks = re.findall(r'```json\s*(\{.*?\})\s*```', response, re.DOTALL)
        for block in json_blocks:
            try:
                data = json.loads(block)
                if "test_cases" in data and isinstance(data["test_cases"], list):
                    log.info(f"Extracted {len(data['test_cases'])} test cases from JSON block")
                    return data["test_cases"]
            except json.JSONDecodeError:
                continue
        
        # Method 3: Parse markdown-formatted test cases (fallback)
        # Pattern: [TC001] Title (Priority: high)
        test_case_pattern = r'\[([TC]\w+)\]\s+(.+?)\s+\(Priority:\s+(\w+)\)'
        matches = re.findall(test_case_pattern, response)
        
        if matches:
            test_cases = []
            for test_id, title, priority in matches:
                # Try to extract steps for this test case
                # Look for "Steps:" followed by numbered list
                tc_section = response[response.find(f'[{test_id}]'):]
                
                steps = []
                steps_match = re.search(r'Steps:\s*\n((?:\s+\d+\..+\n?)+)', tc_section)
                if steps_match:
                    steps_text = steps_match.group(1)
                    steps = [s.strip() for s in re.findall(r'\d+\.\s+(.+)', steps_text)]
                
                # Try to extract expected result
                expected = ""
                expected_match = re.search(r'Expected Result:\s+(.+?)(?:\n\n|\n\d+\.|\Z)', tc_section, re.DOTALL)
                if expected_match:
                    expected = expected_match.group(1).strip()
                
                test_case = {
                    "test_id": test_id,
                    "title": title.strip(),
                    "description": "",
                    "steps": steps,
                    "expected_result": expected,
                    "priority": priority,
                    "tags": []
                }
                test_cases.append(test_case)
            
            if test_cases:
                log.info(f"Extracted {len(test_cases)} test cases from markdown format")
                return test_cases
        
        log.debug("No test cases found in response")
        return None
        
    except Exception as e:
        log.error(f"Error extracting test cases: {e}")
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
        # Look for Python code blocks
        code_blocks = re.findall(r'```python\s*(.*?)\s*```', response, re.DOTALL)
        
        for code in code_blocks:
            # Check if it looks like Selenium code
            if any(keyword in code for keyword in ["selenium", "webdriver", "WebDriver", "driver.find", "driver.get"]):
                log.info("Extracted Selenium code from response")
                return code.strip()
        
        # Alternative: Look for "--- GENERATED CODE ---" section
        if "--- GENERATED CODE ---" in response:
            parts = response.split("--- GENERATED CODE ---")
            if len(parts) > 1:
                code_section = parts[1]
                
                # Find end marker
                if "--- END CODE ---" in code_section:
                    code = code_section.split("--- END CODE ---")[0].strip()
                    log.info("Extracted Selenium code from GENERATED CODE section")
                    return code
        
        log.debug("No Selenium code found in response")
        return None
        
    except Exception as e:
        log.error(f"Error extracting Selenium code: {e}")
        return None


def update_session_state(session_data: Dict[str, Any], response: str) -> Dict[str, Any]:
    """
    Update session state with extracted data from agent response.
    
    Args:
        session_data: Current session data dictionary
        response: Agent's text response
        
    Returns:
        Updated session data dictionary
    """
    # Extract test cases
    test_cases = extract_test_cases(response)
    if test_cases is not None:
        session_data["test_cases"] = test_cases
        log.info(f"Updated session with {len(test_cases)} test cases")
    
    # Extract Selenium code
    selenium_code = extract_selenium_code(response)
    if selenium_code is not None:
        session_data["selenium_code"] = selenium_code
        log.info("Updated session with Selenium code")
    
    return session_data
