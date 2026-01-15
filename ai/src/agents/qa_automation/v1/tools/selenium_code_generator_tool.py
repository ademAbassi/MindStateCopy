# ai/src/agents/qa_automation/v1/tools/selenium_code_generator_tool.py
import json

from dotenv import load_dotenv
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from typing import Dict, Any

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
    """
    test_id = test_case.get('test_id', 'unknown')
    log.info(f"[CODE_GENERATOR] Generating Selenium code - test_id: {test_id}")
    try:
        # Create prompt for code generation
        prompt = f"""
            Convert this test case into executable Python/Selenium code for Docker environment with Chromium.
            Test Case:
            - ID: {test_case.get('test_id', 'N/A')}
            - Title: {test_case.get('title', 'N/A')}
            - Description: {test_case.get('description', 'N/A')}
            - Steps:
            {chr(10).join(f"  {i + 1}. {step}" for i, step in enumerate(test_case.get('steps', [])))}
            - Expected Result: {test_case.get('expected_result', 'N/A')}
            
            HTML Context (first 6000 chars):
            {html_context[:]}
            
            URL: {url}
            
            Docker Environment Requirements:
            - Chrome binary: '/usr/bin/chromium'
            - ChromeDriver: '/usr/bin/chromedriver'
            - Headless mode with options: --no-sandbox, --disable-dev-shm-usage, --disable-gpu
            
            Generate a complete Python function following this pattern:
            
            ```python
            from selenium import webdriver
            from selenium.webdriver.chrome.service import Service
            from selenium.webdriver.chrome.options import Options
            from selenium.webdriver.common.by import By
            from selenium.webdriver.support.ui import WebDriverWait
            from selenium.webdriver.support import expected_conditions as EC
            import time
            
            def test_{test_case.get('test_id', 'tc').lower().replace('-', '_')}():
                driver = None
                try:
                    # Setup Chrome for Docker
                    chrome_options = Options()
                    chrome_options.add_argument('--headless=new')
                    chrome_options.add_argument('--no-sandbox')
                    chrome_options.add_argument('--disable-dev-shm-usage')
                    chrome_options.binary_location = '/usr/bin/chromium'
            
                    service = Service('/usr/bin/chromedriver')
                    driver = webdriver.Chrome(service=service, options=chrome_options)
                    driver.implicitly_wait(30)
            
                    print(f"Starting test: {test_case.get('title', 'N/A')}")
                    driver.get("{url}")
                    time.sleep(2)  # Page load stability
            
                    wait = WebDriverWait(driver, 30)
            
                    # Implement test steps here based on test case
                    # Use reliable selectors: ID > name > CSS selector > XPath
                    # Add print statements after each step
                    # Include assertions for expected results
            
                    print("✅ Test completed successfully")
                    return {{"status": "PASSED", "message": "Test passed"}}
            
                except Exception as e:
                    print(f"❌ Test failed: {{str(e)}}")
                    import traceback
                    traceback.print_exc()
                    return {{"status": "FAILED", "message": str(e)}}
                finally:
                    if driver:
                        driver.quit()
            ```
            
            Requirements:
            1. Use WebDriverWait for dynamic elements
            2. Prefer selectors in order: ID > name > CSS selector > XPath
            3. Add print statements after each major step
            4. Include assertions to verify expected results
            5. Handle errors gracefully with try/except/finally
            
            Return ONLY the complete Python code, no explanations.
            """

        # Call LLM
        log.debug("[CODE_GENERATOR] Calling LLM for code generation")
        response = llm.invoke(prompt)
        code = response.content
        log.debug(f"[CODE_GENERATOR] LLM responded - code_length: {len(code)}")

        # Clean up Markdown code blocks if present
        if "```python" in code:
            code = code.split("```python")[1].split("```")[0].strip()
        elif "```" in code:
            code = code.split("```")[1].split("```")[0].strip()

        log.info(f"[CODE_GENERATOR] Code generated successfully - test_id: {test_case.get('test_id')}")
        return {
            "success": True,
            "test_id": test_case.get('test_id'),
            "test_title": test_case.get('title'),
            "code": code,
            "language": "python",
            "framework": "selenium"
        }

    except Exception as e:
        log.error(f"[CODE_GENERATOR] Generation failed - test_id: {test_case.get('test_id', 'unknown')}, error: {str(e)}")
        return {
            "error": f"Error generating Selenium code: {str(e)}",
            "test_id": test_case.get('test_id', 'unknown'),
            "details": str(type(e).__name__)
        }


def selenium_code_generator_handler(test_case: Dict[str, Any], html_context: str, url: str) -> str:
    """Handler for the Selenium code generator tool"""
    log.info(f"[CODE_GENERATOR] Handler invoked - test_id: {test_case.get('test_id')}")
    result = generate_selenium_code(
        test_case=test_case,
        html_context=html_context,
        url=url
    )
    log.info(f"[CODE_GENERATOR] Handler completed - test_id: {test_case.get('test_id')}, success: {result.get('success', False)}")

    if result.get("error"):
        return f"ERROR: {result['error']}\\nDetails: {result.get('details', 'N/A')}"

    output_lines = [
        f"✅ Generated Selenium code for test case: {result['test_id']}",
        f"📝 Test: {result['test_title']}\\n",
        "--- GENERATED CODE ---",
        result['code'],
        "\\n--- END CODE ---",
        f"\\nLanguage: {result['language']}",
        f"Framework: {result['framework']}",
        "\\n--- RAW JSON (for downstream tools) ---",
        json.dumps(result, indent=2)
    ]

    return "\\n".join(output_lines)


selenium_code_generator_tool = StructuredTool(
    name="generate_selenium_code",
    description="Convert a test case into executable Selenium Python code optimized for Docker environment with Chromium browser and system ChromeDriver.",
    func=selenium_code_generator_handler,
    args_schema=SeleniumCodeGeneratorInput,
)
