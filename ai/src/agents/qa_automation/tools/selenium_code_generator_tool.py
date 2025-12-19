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

        Generate complete, executable Python code using Selenium that works in BOTH Docker (Linux) and Local (Windows/Mac) environments.

        CRITICAL INITIALIZATION (COPY THIS EXACTLY - DO NOT MODIFY):
        ```python
        from selenium import webdriver
        from selenium.webdriver.chrome.service import Service
        from selenium.webdriver.chrome.options import Options
        from selenium.webdriver.common.by import By
        from selenium.webdriver.support.ui import WebDriverWait
        from selenium.webdriver.support import expected_conditions as EC
        from webdriver_manager.chrome import ChromeDriverManager
        from webdriver_manager.core.os_manager import ChromeType
        import platform
        import time

        def test_{test_case.get('test_id', 'tc').lower().replace('-', '_')}():
            \"\"\"
            Test: {test_case.get('title', 'N/A')}
            Description: {test_case.get('description', 'N/A')}
            \"\"\"

            driver = None

            try:
                # Setup Chrome Options
                chrome_options = Options()
                chrome_options.add_argument('--no-sandbox')
                chrome_options.add_argument('--disable-dev-shm-usage')
                chrome_options.add_argument('--disable-gpu')
                chrome_options.add_argument('--headless=new')
                chrome_options.add_argument('--disable-blink-features=AutomationControlled')
                chrome_options.add_argument('--window-size=1920,1080')

                # Detect Environment
                system = platform.system()
                is_linux = system == 'Linux'

                print(f"Detected {{system}} environment")

                # Initialize Service with webdriver-manager
                if is_linux:
                    print("Setting up ChromeDriver for Linux/Docker...")
                    chrome_options.add_argument('--remote-debugging-port=9222')
                    chrome_options.add_argument('--disable-setuid-sandbox')
                    chrome_options.binary_location = '/usr/bin/chromium'

                    service = Service(
                        ChromeDriverManager(chrome_type=ChromeType.CHROMIUM).install()
                    )
                    print(f"ChromeDriver installed successfully")
                else:
                    print("Setting up ChromeDriver for Local environment...")
                    service = Service(ChromeDriverManager().install())
                    print(f"ChromeDriver installed successfully")

                # Initialize WebDriver
                print("Initializing Chrome WebDriver...")
                driver = webdriver.Chrome(service=service, options=chrome_options)
                driver.implicitly_wait(10)
                print("✅ WebDriver initialized successfully")

                # Navigate to URL
                print(f"Starting test: {test_case.get('title', 'N/A')}")
                driver.get("{url}")
                print(f"✅ Navigated to: {url}")

                # Wait for page to load
                time.sleep(2)

                # ==========================================
                # YOUR TEST STEPS HERE
                # ==========================================
                # Use WebDriverWait for all element interactions
                # Example:
                # wait = WebDriverWait(driver, 10)
                # element = wait.until(EC.presence_of_element_located((By.ID, "submit-btn")))
                # element.click()
                # print("✅ Step completed")

                # TODO: Add test steps based on the test case

                # ==========================================
                # END TEST STEPS
                # ==========================================

                print("✅ All test steps completed successfully")
                return {{"status": "PASSED", "message": "Test completed successfully"}}

            except Exception as e:
                print(f"❌ Test FAILED: {{str(e)}}")
                import traceback
                traceback.print_exc()
                return {{"status": "FAILED", "message": str(e)}}

            finally:
                if driver:
                    driver.quit()
                    print("Browser closed")

        if __name__ == "__main__":
            result = test_{test_case.get('test_id', 'tc').lower().replace('-', '_')}()
            print(f"\\nTest Result: {{result}}")
        ```

        CRITICAL Requirements:
        1. COPY THE INITIALIZATION CODE EXACTLY AS SHOWN ABOVE - especially the webdriver-manager imports.
        2. Keep the platform detection logic intact.
        3. Use webdriver_manager.chrome.ChromeDriverManager for automatic driver version matching.
        4. Use WebDriverWait for all element interactions.
        5. Keep the try/except/finally structure.
        6. Only modify the "YOUR TEST STEPS HERE" section based on the HTML context and test steps.
        7. Add explicit waits (time.sleep or WebDriverWait) after navigation and before interactions.
        8. Always include print statements for debugging.
        9. Import traceback in the except block for detailed error messages.

        Based on the HTML context and test steps, generate the appropriate Selenium commands to:
        - Locate elements using the most reliable selectors (prefer ID > data-testid > CSS > XPath)
        - Perform actions (click, send_keys, select, etc.)
        - Add assertions to verify expected results
        - Use WebDriverWait to ensure elements are ready before interacting
        - Add print statements after each major step for debugging

        Example of good test step implementation:
        ```python
        # Step 1: Enter username
        wait = WebDriverWait(driver, 10)
        username_field = wait.until(
            EC.presence_of_element_located((By.ID, "username"))
        )
        username_field.clear()
        username_field.send_keys("testuser")
        print("✅ Step 1: Entered username")

        # Step 2: Click login button
        login_button = wait.until(
            EC.element_to_be_clickable((By.CSS_SELECTOR, "button[type='submit']"))
        )
        login_button.click()
        print("✅ Step 2: Clicked login button")

        # Wait for page transition
        time.sleep(1)

        # Step 3: Verify login successful
        success_message = wait.until(
            EC.presence_of_element_located((By.CLASS_NAME, "success-message"))
        )
        assert "Welcome" in success_message.text, "Login success message not found"
        print("✅ Step 3: Login verified successful")
        ```

        Return ONLY the complete Python code with the test steps filled in, no explanations."""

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

    output_lines = [
        f"✅ Generated Selenium code for test case: {result['test_id']}",
        f"📝 Test: {result['test_title']}\n",
        "--- GENERATED CODE ---",
        result['code'],
        "\n--- END CODE ---",
        f"\nLanguage: {result['language']}",
        f"Framework: {result['framework']}",
        "\n--- RAW JSON (for downstream tools) ---",
        json.dumps(result, indent=2)
    ]

    return "\n".join(output_lines)


selenium_code_generator_tool = StructuredTool(
    name="generate_selenium_code",
    description="Convert a test case into executable Selenium Python code with proper selectors, waits, and error handling. Uses webdriver-manager for automatic ChromeDriver version matching in both Docker and local environments.",
    func=selenium_code_generator_handler,
    args_schema=SeleniumCodeGeneratorInput,
)