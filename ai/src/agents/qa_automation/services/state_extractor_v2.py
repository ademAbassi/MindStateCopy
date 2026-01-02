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
    Extract test execution results from v2 agent response.
    
    The v2 agent outputs JSON blocks with markers like:
    --- EXECUTION RESULTS JSON ---
    { "test_results": [...] }
    --- END EXECUTION RESULTS JSON ---
    
    Args:
        response: The agent's text response
        
    Returns:
        List of test result dictionaries if found, None otherwise
    """
    try:
        # Method 1: Look for "--- EXECUTION RESULTS JSON ---" marker
        if "--- EXECUTION RESULTS JSON ---" in response:
            log.info("🔍 Found EXECUTION RESULTS JSON marker")
            parts = response.split("--- EXECUTION RESULTS JSON ---")
            if len(parts) > 1:
                json_section = parts[1]
                
                # Find end marker
                if "--- END EXECUTION RESULTS JSON ---" in json_section:
                    json_str = json_section.split("--- END EXECUTION RESULTS JSON ---")[0].strip()
                else:
                    json_str = json_section.strip()
                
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
                    if "test_results" in data and isinstance(data["test_results"], list):
                        log.info(f"✅ Extracted {len(data['test_results'])} test results from EXECUTION RESULTS JSON")
                        return data["test_results"]
                except json.JSONDecodeError as e:
                    log.warning(f"⚠️ Failed to parse EXECUTION RESULTS JSON: {e}")
        
        # Method 2: Parse markdown format (fallback)
        log.debug("Attempting fallback: Markdown result parsing")
        test_results = []
        
        # Look for test execution sections with status
        status_pattern = r'##\s+\[([TC]\w+)\]\s+(.+?)\n.*?Status:\s+(✅|❌)?\s*(PASSED|FAILED)'
        matches = re.findall(status_pattern, response, re.IGNORECASE | re.DOTALL)
        
        for test_id, title, emoji, status in matches:
            # Extract section for this result
            result_start = response.find(f'## [{test_id}]')
            next_result = re.search(r'\n##\s+\[TC', response[result_start + 10:])
            result_section = response[result_start:result_start + 10 + next_result.start()] if next_result else response[result_start:]
            
            # Extract output log
            output = None
            output_match = re.search(r'Output Log:\s*\n((?:\s+\u003e.+\n?)+)', result_section)
            if output_match:
                output_lines = output_match.group(1).strip().split('\n')
                output = '\n'.join([line.strip().lstrip('>').strip() for line in output_lines])
            
            # Extract exception/error
            exception = None
            error_match = re.search(r'Exception:\s+(.+?)(?:\n|$)', result_section)
            if error_match:
                exception = error_match.group(1).strip()
            
            test_result = {
                "test_id": test_id,
                "status": status.upper(),
                "success": status.upper() == "PASSED",
                "output": output,
                "errors": None,
                "exception": exception,
                "screenshot_path": None
            }
            test_results.append(test_result)
        
        if test_results:
            log.info(f"✅ Extracted {len(test_results)} test results from markdown format")
            return test_results
        
        log.debug("No test results found in v2 response")
        return None
        
    except Exception as e:
        log.error(f"Error extracting test results from v2 response: {e}", exc_info=True)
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
