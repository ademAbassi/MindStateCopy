#ai/src/agents/qa_automation/tools/selenium_code_generator_tool.py
"""
Selenium code generator tool that converts test cases into executable Python/Selenium code.
"""

from langchain_core.tools import StructuredTool
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional
import os
from dotenv import load_dotenv
import json

load_dotenv()


# -------------------------
# INPUT MODELS
# -------------------------

class SeleniumCodeGeneratorInput(BaseModel):
    test_case: Dict[str, Any] = Field(..., description="Test case object to convert to code")
    html_context: str = Field(..., description="HTML context for selector generation")
    url: str = Field(..., description="URL of the page being tested")


# -------------------------
# IMPLEMENTATION
# -------------------------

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
        # Initialize LLM
        llm = ChatOpenAI(
            model="gpt-4o-mini",
            api_key=os.getenv("OPENAI_API_KEY"),
            temperature=0.2,
        )
        
        # Create prompt for code generation
        prompt = f"""You are a Selenium automation expert. Convert the following test case into executable Python/Selenium code.

Test Case:
- ID: {test_case.get('test_id', 'N/A')}
- Title: {test_case.get('title', 'N/A')}
- Description: {test_case.get('description', 'N/A')}
- Steps:
{chr(10).join(f"  {i+1}. {step}" for i, step in enumerate(test_case.get('steps', [])))}
- Expected Result: {test_case.get('expected_result', 'N/A')}

HTML Context (first 6000 chars):
{html_context[:6000]}

URL: {url}

Generate complete, executable Python code using Selenium that:
1. Uses Chrome webdriver with proper options
2. Navigates to the URL
3. Executes each test step with appropriate selectors
4. Includes waits and error handling
5. Validates the expected result
6. Returns pass/fail status

CRITICAL Requirements:
- Use ROBUST selectors (prefer id, name, then css_selector, avoid xpath when possible)
- Add explicit waits (WebDriverWait) for elements
- Include try/except blocks with meaningful error messages
- Add assertions for validation
- Clean up (quit driver) in finally block
- Use headless mode by default
- Function should be named: test_{test_case.get('test_id', 'tc').lower()}

Return ONLY the Python code, no explanations. The code should be a complete function that can be executed standalone."""

        # Call LLM
        response = llm.invoke(prompt)
        code = response.content
        
        # Clean up markdown code blocks if present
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


# -------------------------
# TOOL WRAPPER
# -------------------------

def selenium_code_generator_handler(test_case: Dict[str, Any], html_context: str, url: str) -> str:
    """Handler for the Selenium code generator tool"""
    result = generate_selenium_code(
        test_case=test_case,
        html_context=html_context,
        url=url
    )
    
    if result.get("error"):
        return f"ERROR: {result['error']}\nDetails: {result.get('details', 'N/A')}"
    
    output_lines = [
        f"✅ Generated Selenium code for test case: {result['test_id']}",
        f"📝 Test: {result['test_title']}\n",
        "--- GENERATED CODE ---",
        result['code'],
        "\n--- END CODE ---",
        f"\nLanguage: {result['language']}",
        f"Framework: {result['framework']}"
    ]
    
    # Also include JSON for downstream tools
    output_lines.append("\n--- RAW JSON (for downstream tools) ---")
    output_lines.append(json.dumps(result, indent=2))
    
    return "\n".join(output_lines)


# -------------------------
# STRUCTURED TOOL
# -------------------------

selenium_code_generator_tool = StructuredTool(
    name="generate_selenium_code",
    description="Convert a test case into executable Selenium Python code with proper selectors, waits, and error handling.",
    func=selenium_code_generator_handler,
    args_schema=SeleniumCodeGeneratorInput,
)
