#ai/src/agents/qa_automation/tools/test_case_generator_tool.py
"""
Test case generator tool that uses LLM to analyze HTML and generate semantic test cases.
"""

from langchain_core.tools import StructuredTool
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field
from typing import List, Dict, Any
import os
from dotenv import load_dotenv
import json

load_dotenv()


# -------------------------
# INPUT/OUTPUT MODELS
# -------------------------

class TestCaseGeneratorInput(BaseModel):
    html_content: str = Field(..., description="HTML content of the page to analyze")
    url: str = Field(..., description="URL of the page being analyzed")
    max_test_cases: int = Field(default=5, description="Maximum number of test cases to generate")


class GeneratedTestCase(BaseModel):
    """Structure for a generated test case"""
    test_id: str
    title: str
    description: str
    steps: List[str]
    expected_result: str
    priority: str  # "high", "medium", "low"
    tags: List[str]


# -------------------------
# IMPLEMENTATION
# -------------------------

def generate_test_cases(html_content: str, url: str, max_test_cases: int = 5) -> Dict[str, Any]:
    """
    Analyze HTML content and generate semantic test cases using LLM.
    
    Args:
        html_content: HTML content of the page
        url: URL of the page
        max_test_cases: Maximum number of test cases to generate
    
    Returns:
        Dictionary containing generated test cases and analysis
    """
    try:
        # Initialize LLM
        llm = ChatOpenAI(
            model="gpt-4o-mini",
            api_key=os.getenv("OPENAI_API_KEY"),
            temperature=0.3,
        )
        
        # Create prompt for test case generation
        prompt = f"""You are a QA automation expert. Analyze the following HTML content from {url} and generate comprehensive test cases.

HTML Content (truncated to first 8000 chars):
{html_content[:8000]}

Your task:
1. Identify all interactive elements (forms, buttons, inputs, links, etc.)
2. Determine the main functionality of the page
3. Generate {max_test_cases} distinct test cases covering:
   - Happy path scenarios
   - Negative test cases (invalid inputs, edge cases)
   - UI validation tests
   - Navigation tests

For each test case, provide:
- test_id: Unique ID (e.g., TC001, TC002)
- title: Clear, descriptive title
- description: Brief explanation of what is being tested
- steps: List of detailed steps to execute the test (be specific about selectors, values)
- expected_result: What should happen when test passes
- priority: "high", "medium", or "low"
- tags: Relevant tags (e.g., "login", "form", "navigation")

IMPORTANT: For each step, identify the specific HTML element attributes (id, name, class, type) that can be used as selectors.

Return your response as a JSON object with this structure:
{{
  "page_analysis": {{
    "main_purpose": "description of page purpose",
    "key_elements": ["list of important elements found"],
    "forms_count": number,
    "inputs_count": number,
    "buttons_count": number
  }},
  "test_cases": [
    {{
      "test_id": "TC001",
      "title": "Test title",
      "description": "Test description",
      "steps": ["Step 1 with specific selector info", "Step 2", ...],
      "expected_result": "Expected outcome",
      "priority": "high",
      "tags": ["tag1", "tag2"]
    }},
    ...
  ]
}}

Only return valid JSON, no additional text."""

        # Call LLM
        response = llm.invoke(prompt)
        content = response.content
        
        # Parse JSON response
        # Remove markdown code blocks if present
        if "```json" in content:
            content = content.split("```json")[1].split("```")[0].strip()
        elif "```" in content:
            content = content.split("```")[1].split("```")[0].strip()
        
        result = json.loads(content)
        
        # Validate structure
        if "test_cases" not in result:
            return {
                "error": "Invalid response structure from LLM",
                "raw_response": content
            }
        
        return {
            "success": True,
            "url": url,
            "page_analysis": result.get("page_analysis", {}),
            "test_cases": result["test_cases"],
            "total_test_cases": len(result["test_cases"])
        }
        
    except json.JSONDecodeError as e:
        return {
            "error": f"Failed to parse LLM response as JSON: {str(e)}",
            "raw_response": content if 'content' in locals() else "No response"
        }
    except Exception as e:
        return {
            "error": f"Error generating test cases: {str(e)}",
            "details": str(type(e).__name__)
        }


# -------------------------
# TOOL WRAPPER
# -------------------------

def test_case_generator_handler(html_content: str, url: str, max_test_cases: int = 5) -> str:
    """Handler for the test case generator tool"""
    print(f"🤖 Analyzing HTML and generating test cases... (this may take 30-60 seconds)")
    
    result = generate_test_cases(
        html_content=html_content,
        url=url,
        max_test_cases=max_test_cases
    )
    
    # Format output as readable string
    if result.get("error"):
        return f"ERROR: {result['error']}\nDetails: {result.get('details', 'N/A')}"
    
    output_lines = [
        f"✅ Generated {result['total_test_cases']} test cases for {result['url']}\n",
        "📊 Page Analysis:",
        f"  Purpose: {result['page_analysis'].get('main_purpose', 'N/A')}",
        f"  Forms: {result['page_analysis'].get('forms_count', 0)}",
        f"  Inputs: {result['page_analysis'].get('inputs_count', 0)}",
        f"  Buttons: {result['page_analysis'].get('buttons_count', 0)}\n",
        "🧪 Test Cases Generated:",
    ]
    
    for tc in result['test_cases']:
        output_lines.append(f"\n  [{tc['test_id']}] {tc['title']} (Priority: {tc['priority']})")
        output_lines.append(f"  Description: {tc['description']}")
        output_lines.append(f"  Steps: {len(tc['steps'])} steps defined")
        output_lines.append(f"  Tags: {', '.join(tc['tags'])}")
    
    # Also include the raw JSON for downstream tools to parse
    output_lines.append("\n--- RAW JSON (for downstream tools) ---")
    output_lines.append(json.dumps(result, indent=2))
    
    return "\n".join(output_lines)


# -------------------------
# STRUCTURED TOOL
# -------------------------

test_case_generator_tool = StructuredTool(
    name="generate_test_cases",
    description="Analyze HTML content and generate comprehensive test cases using AI. Returns both human-readable summary and JSON data for downstream processing.",
    func=test_case_generator_handler,
    args_schema=TestCaseGeneratorInput,
)
