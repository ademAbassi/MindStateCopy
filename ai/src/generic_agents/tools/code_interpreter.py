# ai/src/generic_agents/tools/code_interpreter.py
import os
from langchain_core.tools import StructuredTool
from openai import OpenAI

from ..utils.logger import log

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY_GENERIC_AGENT"))


def openai_code_interpreter(prompt: str) -> str:
    """ Execute Python code using OpenAI Code Interpreter """
    log.info(f"[CODE_INTERPRETER] Executing code - Prompt length: {len(prompt)} chars")
    
    # Create a fresh container for each execution to avoid expiry issues
    try:
        log.info("[CODE_INTERPRETER] Creating new container...")
        container = client.containers.create(
            name="generic-agent-container",
            memory_limit="4g"
        )
        log.info(f"[CODE_INTERPRETER] Container created - ID: {container.id}")
        
        # Execute code in the container
        response = client.responses.create(
            model="gpt-4.1",
            tools=[{
                "type": "code_interpreter",
                "container": container.id
            }],
            tool_choice="required",
            input=prompt
        )
        
        output = response.output_text
        log.info(f"[CODE_INTERPRETER] Execution successful - Output length: {len(output)} chars")
        
        try:
            client.containers.delete(container.id)
            log.info(f"[CODE_INTERPRETER] Container deleted: {container.id}")
        except Exception as cleanup_error:
            log.info(f"[CODE_INTERPRETER] Failed to delete container: {str(cleanup_error)}")
        
        return output
        
    except Exception as e:
        log.info(f"[CODE_INTERPRETER] Execution failed: {str(e)}")
        return f"Code execution failed: {str(e)}"


code_interpreter_tool = StructuredTool.from_function(
    name="openai_code_interpreter",
    description=(
        "Use this tool to run Python code using OpenAI Code Interpreter. "
        "Ideal for calculations, data analysis, file processing, and "
        "complex transformations."
    ),
    func=openai_code_interpreter
)
