"""
Test script for QA automation agent enhancements.
Tests that test_cases and selenium_code are properly populated in responses.
"""

import requests
import json
import logging

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
log = logging.getLogger(__name__)

BASE_URL = "http://localhost:8000"

def test_qa_agent_selenium_code_generation():
    """Test that requesting selenium code for a URL triggers full workflow and returns both test_cases and selenium_code"""
    
    log.info("=" * 80)
    log.info("Testing QA Agent: Selenium Code Generation with URL")
    log.info("=" * 80)
    
    # Step 1: Initialize session
    log.info("\n[1/3] Initializing session...")
    init_response = requests.post(f"{BASE_URL}/api/qa-agent/initialize")
    init_response.raise_for_status()
    session_id = init_response.json()["session_id"]
    log.info(f"✅ Session initialized: {session_id}")
    
    # Step 2: Send test request
    log.info("\n[2/3] Sending request: 'generate a selenium code for this url: https://www.saucedemo.com/'")
    talk_data = {
        "user_input": "generate a selenium code for this url: https://www.saucedemo.com/"
    }
    talk_response = requests.post(
        f"{BASE_URL}/api/qa-agent/talk/{session_id}",
        data=talk_data
    )
    talk_response.raise_for_status()
    result = talk_response.json()
    
    # Step 3: Validate response
    log.info("\n[3/3] Validating response...")
    log.info(f"\nResponse Keys: {list(result.keys())}")
    
    # Check test_cases
    test_cases = result.get("test_cases")
    if test_cases is None:
        log.error("❌ FAILED: test_cases is None")
    elif not isinstance(test_cases, list):
        log.error(f"❌ FAILED: test_cases is not a list, got {type(test_cases)}")
    elif len(test_cases) == 0:
        log.error("❌ FAILED: test_cases is empty")
    else:
        log.info(f"✅ test_cases found: {len(test_cases)} test cases")
        
        # Validate test case structure
        all_complete = True
        for i, tc in enumerate(test_cases):
            tc_id = tc.get("test_id", "N/A")
            title = tc.get("title", "")
            steps = tc.get("steps", [])
            description = tc.get("description", "")
            expected = tc.get("expected_result", "")
            priority = tc.get("priority", "")
            
            log.info(f"\n  Test Case {i+1}: [{tc_id}] {title}")
            log.info(f"    - Description: {'✅' if description else '❌ EMPTY'} ({len(description)} chars)")
            log.info(f"    - Steps: {'✅' if steps else '❌ EMPTY'} ({len(steps)} steps)")
            log.info(f"    - Expected Result: {'✅' if expected else '❌ EMPTY'} ({len(expected)} chars)")
            log.info(f"    - Priority: {priority}")
            
            if not description or not steps or not expected:
                all_complete = False
        
        if all_complete:
            log.info("\n✅ All test cases have complete data (steps, description, expected_result)")
        else:
            log.warning("\n⚠️  Some test cases are missing data fields")
    
    # Check selenium_code
    selenium_code = result.get("selenium_code")
    if selenium_code is None:
        log.error("\n❌ FAILED: selenium_code is None")
    elif not isinstance(selenium_code, str):
        log.error(f"\n❌ FAILED: selenium_code is not a string, got {type(selenium_code)}")
    elif len(selenium_code.strip()) == 0:
        log.error("\n❌ FAILED: selenium_code is empty")
    else:
        log.info(f"\n✅ selenium_code found: {len(selenium_code)} characters")
        log.info(f"   Preview (first 200 chars):\n   {selenium_code[:200]}...")
    
    # Print full response for debugging
    log.info("\n" + "=" * 80)
    log.info("Full Response (formatted):")
    log.info("=" * 80)
    print(json.dumps(result, indent=2))
    
    return result


if __name__ == "__main__":
    try:
        result = test_qa_agent_selenium_code_generation()
        
        # Final summary
        log.info("\n" + "=" * 80)
        log.info("TEST SUMMARY")
        log.info("=" * 80)
        
        has_test_cases = result.get("test_cases") is not None and len(result.get("test_cases", [])) > 0
        has_selenium_code = result.get("selenium_code") is not None and len(result.get("selenium_code", "").strip()) > 0
        
        if has_test_cases and has_selenium_code:
            log.info("✅ TEST PASSED: Both test_cases and selenium_code are populated")
        else:
            log.error("❌ TEST FAILED:")
            if not has_test_cases:
                log.error("   - test_cases is missing or empty")
            if not has_selenium_code:
                log.error("   - selenium_code is missing or empty")
        
    except Exception as e:
        log.error(f"❌ TEST ERROR: {e}", exc_info=True)
