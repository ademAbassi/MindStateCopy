#ai/src/agents/qa_automation/tools/file_tools.py
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field


# ------------------------------------------------------
# INPUT MODEL
# ------------------------------------------------------

class SaveYAMLTestInput(BaseModel):
    test_name: str = Field(..., description="Name of the YAML test file")
    yaml_content: str = Field(..., description="Full YAML test definition")


# ------------------------------------------------------
# TOOL IMPLEMENTATION
# ------------------------------------------------------

def save_yaml_file(test_name: str, yaml_content: str):
    """Save YAML test file to /tests/ folder."""
    import os
    
    # Create tests directory if it doesn't exist
    os.makedirs("tests", exist_ok=True)
    
    path = f"tests/{test_name}.yaml"

    try:
        with open(path, "w", encoding="utf-8") as f:
            f.write(yaml_content)

        return f"YAML test saved: {path}"

    except Exception as e:
        return f"ERROR: {str(e)}"


# ------------------------------------------------------
# STRUCTURED TOOL
# ------------------------------------------------------

generate_yaml_test_tool = StructuredTool(
    name="generate_yaml_test",
    description="Save a generated YAML UI test file.",
    func=save_yaml_file,
    args_schema=SaveYAMLTestInput
)
