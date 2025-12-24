# ai/src/generic_agents/tools/code_interpreter.py
import os
from langchain_core.tools import StructuredTool
from openai import OpenAI


client = OpenAI(api_key=os.getenv("OPENAI_API_KEY_GENERIC_AGENT"))

# Create once and reuse (per user/session ideally)
container = client.containers.create(
    name="bank-agent-container",
    memory_limit="4g"
)

def openai_code_interpreter(prompt: str) -> str:
    """ Execute Python code using OpenAI Code Interpreter """
    response = client.responses.create(
        model="gpt-4.1",
        tools=[{
            "type": "code_interpreter",
            "container": container.id
        }],
        tool_choice="required",
        input=prompt
    )

    return response.output_text


code_interpreter_tool = StructuredTool.from_function(
    name="openai_code_interpreter",
    description=(
        "Use this tool to run Python code using OpenAI Code Interpreter. "
        "Ideal for calculations, data analysis, file processing, and "
        "complex transformations."
    ),
    func=openai_code_interpreter
)
