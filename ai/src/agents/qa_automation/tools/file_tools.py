import os
from langchain_core.tools import Tool

BASE_DIR = os.path.dirname(os.path.dirname(__file__))
TESTS_DIR = os.path.join(BASE_DIR, "tests")

def generate_yaml_test(test_name: str, yaml_content: str):
    path = os.path.join(TESTS_DIR, f"{test_name}.yaml")
    with open(path, "w", encoding="utf-8") as f:
        f.write(yaml_content)
    return f"YAML test generated at: {path}"

generate_yaml_test_tool = Tool(
    name="generate_yaml_test",
    description="Save YAML UI test. Args: {'test_name': str, 'yaml_content': str}",
    func=lambda args: generate_yaml_test(**args),
)
