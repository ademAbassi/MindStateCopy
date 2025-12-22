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

Generate executable Python code for Docker environment with Chromium browser.

CRITICAL: COPY THIS INITIALIZATION EXACTLY - DO NOT MODIFY:
```python
from selenium import webdriver
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
import time

def test_{test_case.get('test_id', 'tc').lower().replace('-', '_')}():
    \"\"\"
    Test: {test_case.get('title', 'N/A')}
    Description: {test_case.get('description', 'N/A')}
    \"\"\"

    driver = None

    try:
        print("Setting up Chrome options...")
        chrome_options = Options()
        chrome_options.add_argument('--headless=new')
        chrome_options.add_argument('--no-sandbox')
        chrome_options.add_argument('--disable-dev-shm-usage')
        chrome_options.add_argument('--disable-gpu')
        chrome_options.add_argument('--disable-blink-features=AutomationControlled')
        chrome_options.add_argument('--window-size=1920,1080')

        # CRITICAL: Use Chromium browser (installed in Docker via apt-get)
        chrome_options.binary_location = '/usr/bin/chromium'
        print("Using Chromium browser: /usr/bin/chromium")

        # CRITICAL: Use system ChromeDriver (matches Chromium version)
        service = Service('/usr/bin/chromedriver')
        print("Using ChromeDriver: /usr/bin/chromedriver")

        print("Initializing WebDriver...")
        driver = webdriver.Chrome(service=service, options=chrome_options)
        driver.implicitly_wait(10)
        print("✅ WebDriver initialized successfully")

        print(f"Starting test: {test_case.get('title', 'N/A')}")
        driver.get("{url}")
        print(f"✅ Navigated to: {url}")

        # Wait for page to load
        time.sleep(2)

        # ==========================================
        # YOUR TEST STEPS HERE
        # ==========================================
        # Use WebDriverWait for element interactions
        # Example:
        # wait = WebDriverWait(driver, 10)
        # element = wait.until(EC.presence_of_element_located((By.ID, "username")))
        # element.send_keys("testuser")
        # print("✅ Entered username")

        # TODO: Implement test steps based on test case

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
```

CRITICAL Requirements:
1. MUST use '/usr/bin/chromium' as binary_location (installed by Dockerfile)
2. MUST use '/usr/bin/chromedriver' as service path (installed by Dockerfile)
3. DO NOT import: platform, os, webdriver_manager, pytest
4. DO NOT use ChromeDriverManager - use hardcoded paths only
5. Use WebDriverWait for dynamic element interactions
6. Add time.sleep(2) after navigation for page stability
7. Include print statements for debugging
8. Keep try/except/finally structure
9. Only modify "YOUR TEST STEPS HERE" section

Based on the HTML context and test steps, generate Selenium commands to:
- Locate elements using reliable selectors (prefer: ID > name > CSS selector > XPath)
- Perform actions (click, send_keys, select, etc.)
- Add WebDriverWait before interacting with elements
- Add assertions to verify expected results
- Include print statements after each major step

Example of proper test step implementation:
```python
# Step 1: Enter username
wait = WebDriverWait(driver, 10)
username_field = wait.until(EC.presence_of_element_located((By.ID, "username")))
username_field.clear()
username_field.send_keys("student")
print("✅ Step 1: Entered username")

# Step 2: Enter password
password_field = wait.until(EC.presence_of_element_located((By.ID, "password")))
password_field.clear()
password_field.send_keys("Password123")
print("✅ Step 2: Entered password")

# Step 3: Click submit
submit_button = wait.until(EC.element_to_be_clickable((By.ID, "submit")))
submit_button.click()
print("✅ Step 3: Clicked submit button")

# Wait for page transition
time.sleep(1)

# Step 4: Verify success
success_element = wait.until(EC.presence_of_element_located((By.CLASS_NAME, "post-title")))
assert "Logged In Successfully" in success_element.text, "Login verification failed"
print("✅ Step 4: Login verified successfully")
```

Return ONLY the complete Python code with test steps implemented, no explanations."""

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
    description="Convert a test case into executable Selenium Python code optimized for Docker environment with Chromium browser and system ChromeDriver.",
    func=selenium_code_generator_handler,
    args_schema=SeleniumCodeGeneratorInput,
)