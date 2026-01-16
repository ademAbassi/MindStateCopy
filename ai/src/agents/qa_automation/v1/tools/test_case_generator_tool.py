# ai/src/agents/qa_automation/v1/tools/test_case_generator_tool.py
import json

from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from typing import List, Dict, Any

from ..agent.openai_client import llm
from ..utils.logger import log


class TestCaseGeneratorInput(BaseModel):
    html_content: str = Field(..., description="HTML content of the page to analyze")
    url: str = Field(..., description="URL of the page being analyzed")
    max_test_cases: int = Field(default=3, description="Maximum number of test cases to generate (default: 3)")


class GeneratedTestCase(BaseModel):
    """Structure for a generated test case"""
    test_id: str
    title: str
    description: str
    steps: List[str]
    expected_result: str
    priority: str  # "high", "medium", "low"
    tags: List[str]


def generate_test_cases(html_content: str, url: str, max_test_cases: int = 3) -> Dict[str, Any]:
    """ Analyze HTML content and generate semantic test cases using LLM """
    log.debug(f"[TEST_GENERATOR] Starting generation - url: {url}, max_cases: {max_test_cases}")
    content = None
    try:
        # Use the actual max_test_cases parameter
        prompt = f"""
            Analyze the HTML content and generate {max_test_cases} comprehensive test cases for {url}.
            
            HTML Content (first 8000 chars):
            {html_content[:8000]}
            
            Generate {max_test_cases} diverse test cases covering:
            1. Primary happy path scenarios (valid inputs, successful flows)
            2. Critical negative test cases (invalid inputs, error handling)
            3. Edge cases and boundary conditions
            
            For each test case, identify specific HTML element attributes (id, name, class, type) to use as selectors.
            
            Return ONLY valid JSON with this exact structure:
            {{
              "page_analysis": {{
                "main_purpose": "description of page purpose",
                "key_elements": ["list of important interactive elements"],
                "forms_count": number,
                "inputs_count": number,
                "buttons_count": number
              }},
              "test_cases": [
                {{
                  "test_id": "TC001",
                  "title": "Clear, descriptive title",
                  "description": "Brief explanation of what is being tested",
                  "steps": [
                    "Step 1 with specific selector info (e.g., 'Enter username in field with id=username')",
                    "Step 2...",
                    "..."
                  ],
                  "expected_result": "What should happen when test passes",
                  "priority": "high|medium|low",
                  "tags": ["relevant", "tags"]
                }},
                // ... more test cases up to {max_test_cases}
              ]
            }}
            
            Ensure test_id follows pattern: TC001, TC002, TC003, etc.
            Return only the JSON object, no additional text.
        """

        # Call LLM
        log.debug("[TEST_GENERATOR] Calling LLM for test case generation")
        response = llm.invoke(prompt)
        content = response.content
        log.debug(f"[TEST_GENERATOR] LLM response received - length: {len(content)}")

        # Parse JSON response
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

        log.info(f"[TEST_GENERATOR] Generated {len(result['test_cases'])} test cases for {url}")
        return {
            "success": True,
            "url": url,
            "page_analysis": result.get("page_analysis", {}),
            "test_cases": result["test_cases"],
            "total_test_cases": len(result["test_cases"])
        }

    except json.JSONDecodeError as e:
        log.warning(f"[TEST_GENERATOR] JSON parse failed - error: {str(e)}")
        return {
            "error": f"Failed to parse LLM response as JSON: {str(e)}",
            "raw_response": content if content else "No response"
        }
    except Exception as e:
        log.error(f"[TEST_GENERATOR] Generation failed - error: {str(e)}")
        return {
            "error": f"Error generating test cases: {str(e)}",
            "details": str(type(e).__name__)
        }


def test_case_generator_handler(html_content: str, url: str, max_test_cases: int = 3) -> str:
    """ Handler for the test case generator tool """
    log.info(f"[TEST_GENERATOR] Handler invoked - url: {url}, max_cases: {max_test_cases}")

    result = generate_test_cases(
        html_content=html_content,
        url=url,
        max_test_cases=max_test_cases
    )

    log.info(f"[TEST_GENERATOR] Completed - generated: {result.get('total_test_cases', 0)} test cases")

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


test_case_generator_tool = StructuredTool(
    name="generate_test_cases",
    description="Analyze HTML content and generate comprehensive test cases using AI. Returns both human-readable summary and JSON data for downstream processing. Supports generating multiple test cases (default: 3).",
    func=test_case_generator_handler,
    args_schema=TestCaseGeneratorInput,
)
