#ai/src/agents/qa_automation/tools/file_tools.py
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field


# ------------------------------------------------------
# INPUT MODEL
# ------------------------------------------------------

class GenerateYAMLTestInput(BaseModel):
    test_name: str = Field(..., description="Name of the test")
    yaml_content: str = Field(..., description="Full YAML test definition")


# ------------------------------------------------------
# TOOL IMPLEMENTATION
# ------------------------------------------------------

def generate_yaml_string(test_name: str, yaml_content: str):
    """Generate and return YAML test content."""
    
    # We simply return the formatted result so the agent can display it
    # or pass it to the user.
    return f"--- YAML GENERATED FOR: {test_name} ---\n{yaml_content}\n--- END YAML ---"


# ------------------------------------------------------
# STRUCTURED TOOL
# ------------------------------------------------------

generate_yaml_test_tool = StructuredTool(
    name="generate_yaml_test",
    description="Generate a YAML UI test definition string.",
    func=generate_yaml_string,
    args_schema=GenerateYAMLTestInput
)
