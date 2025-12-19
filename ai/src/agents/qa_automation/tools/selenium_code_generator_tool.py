# ai/src/agents/qa_automation/tools/selenium_code_generator_tool.py
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from typing import Dict, Any
from dotenv import load_dotenv
import json

from ..agent.openai_client import llm
from ..utils.logger import log

load_dotenv()


class SeleniumCodeGeneratorInput(BaseModel):
    test_case: Dict[str, Any] = Field(..., description="Test case object to convert to code")
    html_context: str = Field(..., description="HTML context for selector generation")
    url: str = Field(..., description="URL of the page being tested")


def generate_selenium_code(test_case: Dict[str, Any], html_context: str, url: str) -> Dict[str, Any]:
    """
    Convert a test case into executable Selenium Python code.

    Args:
        test_case: Test case object with title, steps, expected_result
        html_context: HTML content for finding appropriate selectors
        url: URL of the page

    Returns:
        Dictionary with generated code and metadata
    """
    try:

        # Create prompt for code generation
        prompt = f"""You are a Selenium automation expert. Convert the following test case into executable Python/Selenium code.

        Test Case:
        - ID: {test_case.get('test_id', 'N/A')}
        - Title: {test_case.get('title', 'N/A')}
        - Description: {test_case.get('description', 'N/A')}
        - Steps:
        {chr(10).join(f"  {i + 1}. {step}" for i, step in enumerate(test_case.get('steps', [])))}
        - Expected Result: {test_case.get('expected_result', 'N/A')}

        HTML Context (first 6000 chars):
        {html_context[:6000]}

        URL: {url}

        Generate complete, executable Python code using Selenium that works in Docker containers.

        CRITICAL INITIALIZATION (MUST USE THIS EXACT PATTERN):
        ```python
        from selenium import webdriver
        from selenium.webdriver.chrome.service import Service
        from selenium.webdriver.chrome.options import Options
        from selenium.webdriver.common.by import By
        from selenium.webdriver.support.ui import WebDriverWait
        from selenium.webdriver.support import expected_conditions as EC
        from webdriver_manager.chrome import ChromeDriverManager
        import os

        def test_{test_case.get('test_id', 'tc').lower().replace('-', '_')}():
            \"\"\"
            Test: {test_case.get('title', 'N/A')}
            Description: {test_case.get('description', 'N/A')}
            \"\"\"

            # Chrome options for Docker/container environments
            chrome_options = Options()
            chrome_options.add_argument('--headless=new')
            chrome_options.add_argument('--no-sandbox')
            chrome_options.add_argument('--disable-dev-shm-usage')
            chrome_options.add_argument('--disable-gpu')
            chrome_options.add_argument('--window-size=1920,1080')

            # Check if running in Docker (use system ChromeDriver)
            is_docker = os.path.exists('/.dockerenv')
            chromedriver_path = os.getenv('CHROMEDRIVER_PATH', '/usr/bin/chromedriver')
            chrome_bin = os.getenv('CHROME_BIN', '/usr/bin/chromium')

            if is_docker and os.path.exists(chromedriver_path):
                service = Service(chromedriver_path)
                if os.path.exists(chrome_bin):
                    chrome_options.binary_location = chrome_bin
            else:
                service = Service(ChromeDriverManager().install())

            driver = None
            try:
                driver = webdriver.Chrome(service=service, options=chrome_options)
                driver.implicitly_wait(10)

                print(f"Starting test: {test_case.get('title', 'N/A')}")

                # Navigate to URL
                driver.get("{url}")
                print(f"✅ Navigated to: {url}")

                # YOUR TEST STEPS HERE
                # For each test step, add print statements with ✅ or ❌
                # Example:
                # print("Step 1: Clicking submit button...")
                # element = driver.find_element(By.ID, "submit")
                # element.click()
                # print("✅ Step 1 completed")

                # For validations:
                # if condition_met:
                #     print("✅ Validation passed: description")
                # else:
                #     print("❌ Validation failed: description")
                #     return {{"status": "FAILED", "message": "Specific failure reason"}}

                print("✅ All test steps completed successfully")
                return {{"status": "PASSED", "message": "Test completed successfully"}}

            except Exception as e:
                print(f"❌ Test FAILED with exception: {{str(e)}}")
                return {{"status": "FAILED", "message": str(e)}}

            finally:
                if driver:
                    driver.quit()
                    print("Browser closed")
        ```

        CRITICAL Requirements:
        1. Use ROBUST selectors (prefer id, name, then css_selector, avoid xpath when possible)
        2. Add explicit waits (WebDriverWait) for elements
        3. Include try/except blocks with meaningful error messages
        4. Add print statements with ✅ for success and ❌ for failures
        5. For each validation, print ✅ if passed or ❌ if failed, then return FAILED status
        6. Clean up (quit driver) in finally block
        7. Function must be named: test_{test_case.get('test_id', 'tc').lower().replace('-', '_')}
        8. Return dict with status and message
        9. MUST work in Docker containers (headless mode)
        10. MUST check for Docker environment and use appropriate ChromeDriver

        Return ONLY the Python code, no explanations."""

        # Call LLM
        response = llm.invoke(prompt)
        code = response.content

        # Clean up Markdown code blocks if present
        if "```python" in code:
            code = code.split("```python")[1].split("```")[0].strip()
        elif "```" in code:
            code = code.split("```")[1].split("```")[0].strip()

        return {
            "success": True,
            "test_id": test_case.get('test_id'),
            "test_title": test_case.get('title'),
            "code": code,
            "language": "python",
            "framework": "selenium"
        }

    except Exception as e:
        return {
            "error": f"Error generating Selenium code: {str(e)}",
            "test_id": test_case.get('test_id', 'unknown'),
            "details": str(type(e).__name__)
        }

def selenium_code_generator_handler(test_case: Dict[str, Any], html_context: str, url: str) -> str:
    """Handler for the Selenium code generator tool"""
    log.info(f"Start: Generating Selenium code for test case {test_case.get('test_id')}")
    result = generate_selenium_code(
        test_case=test_case,
        html_context=html_context,
        url=url
    )
    log.info("Complete: Selenium code generation successful")

    if result.get("error"):
        return f"ERROR: {result['error']}\nDetails: {result.get('details', 'N/A')}"

    output_lines = [f"✅ Generated Selenium code for test case: {result['test_id']}",
                    f"📝 Test: {result['test_title']}\n",
                    "--- GENERATED CODE ---", result['code'],
                    "\n--- END CODE ---",
                    f"\nLanguage: {result['language']}",
                    f"Framework: {result['framework']}",
                    "\n--- RAW JSON (for downstream tools) ---",
                    json.dumps(result, indent=2)
                    ]

    return "\n".join(output_lines)


selenium_code_generator_tool = StructuredTool(
    name="generate_selenium_code",
    description="Convert a test case into executable Selenium Python code with proper selectors, waits, and error handling.",
    func=selenium_code_generator_handler,
    args_schema=SeleniumCodeGeneratorInput,
)