# ai/src/agents/qa_automation/v1/services/state_extractor.py
import json
import re
from typing import Optional, Dict, List, Any

from ..utils.logger import log


def extract_test_cases(response: str) -> Optional[List[Dict[str, Any]]]:
    """
    Extract test cases from agent response.

    Args:
        response: The agent's text response

    Returns:
        List of test case dictionaries if found, None otherwise
    """
    log.debug("[STATE_EXTRACTOR] extract_test_cases called")
    try:
        # Method 1: Look for "RAW JSON" section that tools output
        if "--- RAW JSON (for downstream tools) ---" in response:
            log.info("[STATE_EXTRACTOR] Found RAW JSON marker - attempting extraction")
            # Extract JSON after this marker
            parts = response.split("--- RAW JSON (for downstream tools) ---")
            if len(parts) > 1:
                json_str = parts[1].strip()
                log.debug(f"Extracted content after marker, length: {len(json_str)} chars")
                
                # Remove Markdown code block if present (agent might wrap it)
                if json_str.startswith("```json"):
                    json_str = json_str[7:]  # Remove ```json
                    if "```" in json_str:
                        json_str = json_str[:json_str.find("```")]
                    json_str = json_str.strip()
                    log.debug("Removed code block wrapper from RAW JSON")
                elif json_str.startswith("```"):
                    json_str = json_str[3:]  # Remove ```
                    if "```" in json_str:
                        json_str = json_str[:json_str.find("```")]
                    json_str = json_str.strip()
                    log.debug("Removed generic code block wrapper from RAW JSON")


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
                    log.debug(f"Found matching braces, extracted JSON of {json_end} chars")
                else:
                    log.warning("⚠️ Could not find matching closing brace for JSON object")

                # Parse JSON
                try:
                    data = json.loads(json_str)
                    log.debug(f"Successfully parsed JSON. Top-level keys: {list(data.keys())}")

                    # Check if it has test_cases field
                    if "test_cases" in data and isinstance(data["test_cases"], list):
                        log.info(f"[STATE_EXTRACTOR] Extracted {len(data['test_cases'])} test cases from RAW JSON")
                        return data["test_cases"]
                    else:
                        log.warning(f"⚠️ RAW JSON found but no test_cases field. Available keys: {list(data.keys())}")
                except json.JSONDecodeError as e:
                    log.warning(f"⚠️ Failed to parse RAW JSON: {e}. JSON preview: {json_str[:200]}...")
                    log.debug("Trying fallback methods...")
        else:
            log.debug("No RAW JSON marker found in response, trying other methods")

        # Method 2: Look for JSON code blocks with test_cases
        log.debug("Attempting Method 2: JSON code blocks")
        json_blocks = re.findall(r'```json\s*(\{.*?\})\s*```', response, re.DOTALL)
        log.debug(f"Found {len(json_blocks)} JSON code blocks")
        for idx, block in enumerate(json_blocks):
            try:
                data = json.loads(block)
                if "test_cases" in data and isinstance(data["test_cases"], list):
                    log.info(f"[STATE_EXTRACTOR] Extracted {len(data['test_cases'])} test cases from JSON block #{idx+1}")
                    return data["test_cases"]
            except json.JSONDecodeError as e:
                log.debug(f"JSON block #{idx+1} parse failed: {e}")
                continue

        # Method 3: Parse markdown-formatted test cases (fallback)
        log.debug("Attempting Method 3: Markdown format parsing")
        # Pattern: [TC001] Title (Priority: high) or just [TC001] Title** (Priority: high)
        test_case_pattern = r'\[([TC]\w+)\]\s+(.+?)(?:\*\*)?\s+\(Priority:\s+(\w+)\)'
        matches = re.findall(test_case_pattern, response, re.IGNORECASE)
        log.debug(f"Found {len(matches)} test case patterns in markdown")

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
                log.info(f"[STATE_EXTRACTOR] Extracted {len(test_cases)} test cases from markdown format")
                # Log details about what was extracted
                for tc in test_cases:
                    log.debug(
                        f"  - {tc['test_id']}: {len(tc['steps'])} steps, description: {bool(tc['description'])}, expected: {bool(tc['expected_result'])}")
                return test_cases

        log.debug("No test cases found in response")
        return None

    except Exception as e:
        log.error(f"[STATE_EXTRACTOR] Error extracting test cases - error: {e}")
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
                        log.info("[STATE_EXTRACTOR] Extracted Selenium code from RAW JSON")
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
                    log.info("[STATE_EXTRACTOR] Extracted Selenium code from GENERATED CODE section")
                    return code

        # Method 3: Look for Python code blocks
        code_blocks = re.findall(r'```python\s*(.*?)\s*```', response, re.DOTALL)

        for code in code_blocks:
            # Check if it looks like Selenium code
            if any(keyword in code for keyword in ["selenium", "webdriver", "WebDriver", "driver.find", "driver.get"]):
                log.info("[STATE_EXTRACTOR] Extracted Selenium code from python code block")
                return code.strip()

        log.debug("No Selenium code found in response")
        return None

    except Exception as e:
        log.error(f"[STATE_EXTRACTOR] Error extracting Selenium code - error: {e}")
        return None


def extract_test_results(response: str) -> Optional[List[Dict[str, Any]]]:
    """
    Extract test execution results from agent response.
    
    Args:
        response: The agent's text response
        
    Returns:
        List of test result dictionaries if found, None otherwise
    """
    log.debug("[STATE_EXTRACTOR] extract_test_results called")
    try:
        test_results = []
        
        # Method 1: Look for execution completion markers
        # Pattern: ✅ Test Execution Completed: TC001 or ❌ Test Execution Failed: TC001
        success_pattern = r'✅\s+Test Execution Completed:\s+(\w+)'
        failed_pattern = r'❌\s+Test Execution Failed:\s+(\w+)'
        
        success_matches = re.findall(success_pattern, response)
        failed_matches = re.findall(failed_pattern, response)
        
        # Process successful tests
        for test_id in success_matches:
            log.debug(f"[STATE_EXTRACTOR] Found successful test execution: {test_id}")
            
            # Extract the test result section
            section_start = response.find(f"Test Execution Completed: {test_id}")
            if section_start == -1:
                continue
                
            # Find the next test or end of response
            section_end = len(response)
            next_test = re.search(r'[✅❌]\s+Test Execution (Completed|Failed):', response[section_start + 10:])
            if next_test:
                section_end = section_start + 10 + next_test.start()
            
            section = response[section_start:section_end]
            
            # Extract status
            status_match = re.search(r'Status:\s+(\w+)', section)
            status = status_match.group(1) if status_match else "PASSED"
            
            # Extract output
            output = None
            output_match = re.search(r'--- OUTPUT ---\s*(.*?)\s*--- END OUTPUT ---', section, re.DOTALL)
            if output_match:
                output = output_match.group(1).strip()
            
            # Extract errors/warnings
            errors = None
            error_match = re.search(r'⚠️\s+Warnings/Errors:\s*(.*?)(?:\n\n|$)', section, re.DOTALL)
            if error_match:
                errors = error_match.group(1).strip()
            
            # Extract return value
            result_value = None
            result_match = re.search(r'Return Value:\s+(.+?)(?:\n|$)', section)
            if result_match:
                result_value = result_match.group(1).strip()
            
            test_results.append({
                "test_id": test_id,
                "status": status,
                "success": True,
                "output": output,
                "errors": errors,
                "result": result_value,
                "exception": None,
                "traceback": None
            })
        
        # Process failed tests
        for test_id in failed_matches:
            log.debug(f"Found failed test execution: {test_id}")
            
            # Extract the test result section
            section_start = response.find(f"Test Execution Failed: {test_id}")
            if section_start == -1:
                continue
                
            # Find the next test or end of response
            section_end = len(response)
            next_test = re.search(r'[✅❌]\s+Test Execution (Completed|Failed):', response[section_start + 10:])
            if next_test:
                section_end = section_start + 10 + next_test.start()
            
            section = response[section_start:section_end]
            
            # Extract status
            status_match = re.search(r'Status:\s+(\w+)', section)
            status = status_match.group(1) if status_match else "FAILED"
            
            # Extract output
            output = None
            output_match = re.search(r'--- OUTPUT ---\s*(.*?)\s*--- END OUTPUT ---', section, re.DOTALL)
            if output_match:
                output = output_match.group(1).strip()
            
            # Extract exception
            exception = None
            exception_match = re.search(r'Exception:\s+(.+?)(?:\n|$)', section)
            if exception_match:
                exception = exception_match.group(1).strip()
            
            # Extract traceback
            traceback_text = None
            traceback_match = re.search(r'Traceback:\s*(.*?)(?:\n\n|$)', section, re.DOTALL)
            if traceback_match:
                traceback_text = traceback_match.group(1).strip()
            
            test_results.append({
                "test_id": test_id,
                "status": status,
                "success": False,
                "output": output,
                "errors": None,
                "result": None,
                "exception": exception,
                "traceback": traceback_text
            })

        # Method 4: Parse "Execution Results" section with bullet points
        # Look for "### ... Execution Results"
        exec_results_match = re.search(r'###\s*\d+\.\s*.*Execution Results', response, re.IGNORECASE)
        if exec_results_match:
            log.debug("Found 'Execution Results' section (Method 4)")
            section_start = exec_results_match.start()
            # Find end of section (next ### or end of string)
            next_section = re.search(r'\n###\s*\d+\.', response[section_start + 10:])
            section_end = (section_start + 10 + next_section.start()) if next_section else len(response)
            
            section = response[section_start:section_end]
            
            # Extract Status
            status_match = re.search(r'-\s*\*\*Status\*\*:\s*(?:✅|❌)?\s*(\w+)', section)
            status = status_match.group(1) if status_match else "UNKNOWN"
            
            # Extract Output Log
            output_log = ""
            output_match = re.search(r'-\s*\*\*Output Log\*\*:\s*\n((?:\s*>.*\n?)+)', section)
            if output_match:
                output_lines = output_match.group(1).strip().split('\n')
                # Remove '>' prefix and join
                output_log = '\n'.join([line.strip().lstrip('>').strip() for line in output_lines])
            
            # Try to find Test ID from previous section
            test_id = "UNKNOWN"
            # Look backwards for "Test Case Details"
            # We look in the text BEFORE the execution results
            pre_text = response[:section_start]
            # Find the last occurrence of Test Case Details
            details_iter = re.finditer(r'###\s*\d+\.\s*.*Test Case Details', pre_text, re.IGNORECASE)
            last_details_match = None
            for m in details_iter:
                last_details_match = m
            
            if last_details_match:
                details_section = pre_text[last_details_match.start():]
                # Try to extract ID
                id_match = re.search(r'-\s*\*\*Test ID\*\*:\s*(\w+)', details_section)
                if id_match:
                    test_id = id_match.group(1)
                else:
                    # If ID is empty or not found, maybe use Title?
                    # Or just leave as UNKNOWN or generate one
                    pass

            result = {
                "test_id": test_id,
                "status": status,
                "success": status.upper() == "PASSED",
                "output": output_log,
                "errors": None,
                "result": None,
                "exception": None,
                "traceback": None
            }
            test_results.append(result)
        
        if test_results:
            log.info(f"[STATE_EXTRACTOR] Extracted {len(test_results)} test results")
            for tr in test_results:
                log.debug(f"  - {tr['test_id']}: {tr['status']} (success={tr['success']})")
            return test_results
        
        log.debug("No test results found in response")
        return None
        
    except Exception as e:
        log.error(f"[STATE_EXTRACTOR] Error extracting test results - error: {e}")
        return None


def update_session_state(
        session_data: Dict[str, Any],
        response: Optional[str] = None,
        test_cases: Optional[List[Dict[str, Any]]] = None,
        selenium_code: Optional[str] = None,
        test_results: Optional[List[Dict[str, Any]]] = None
) -> Dict[str, Any]:
    """
    Update session state with extracted data from agent response or direct values.
    
    Args:
        session_data: Current session data dictionary
        response: Agent's text response (optional if directly updating)
        test_cases: Direct test cases to update (optional)
        selenium_code: Direct Selenium code to update (optional)
        test_results: Direct test results to update (optional)
        
    Returns:
        Updated session data dictionary
    """
    # If response is provided, extract from it
    if response:
        # Extract test cases from response
        extracted_test_cases = extract_test_cases(response)
        if extracted_test_cases is not None:
            session_data["test_cases"] = extracted_test_cases
            log.info(f"[STATE_EXTRACTOR] Updated session with {len(extracted_test_cases)} test cases")
        
        # Extract Selenium code from response
        extracted_selenium_code = extract_selenium_code(response)
        if extracted_selenium_code is not None:
            session_data["selenium_code"] = extracted_selenium_code
            log.info("[STATE_EXTRACTOR] Updated session with Selenium code")
        
        # Extract test results from response
        extracted_test_results = extract_test_results(response)
        if extracted_test_results is not None:
            session_data["test_results"] = extracted_test_results
            log.info(f"[STATE_EXTRACTOR] Updated session with {len(extracted_test_results)} test results")
    
    # Direct updates override extracted values
    if test_cases is not None:
        session_data["test_cases"] = test_cases
        log.info(f"[STATE_EXTRACTOR] Direct update: {len(test_cases)} test cases")
    
    if selenium_code is not None:
        session_data["selenium_code"] = selenium_code
        log.info("[STATE_EXTRACTOR] Direct update: Selenium code")
    
    if test_results is not None:
        session_data["test_results"] = test_results
        log.info(f"[STATE_EXTRACTOR] Direct update: {len(test_results)} test results")
    
    return session_data
