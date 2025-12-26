import os
from langchain.agents import create_agent, Tool
from langchain_openai import ChatOpenAI

# 1. Define Tools
# We need to define 'tools' before passing it to the function.
def dummy_function(query: str) -> str:
    """A dummy function that returns a hardcoded response."""
    return "This is a dummy response."

tools = [
    Tool(
        name="DummyTool",
        func=dummy_function,
        description="A dummy tool for testing the agent."
    )
]

# 2. Initialize Model
# Using the parameters specified by the user.
# Ensure OPENAI_API_KEY is set in your environment variables.
model = ChatOpenAI(
    model="gpt-5",
    temperature=0.1,
    max_tokens=1000,
    timeout=30
)

# 3. Create Agent
# Using the requested function and signature.
# Note: Ensure that the 'create_agent' function expects these arguments. 
# Typical LangChain usage often involves specific agent types (e.g., create_tool_calling_agent), 
# but we follow the requested syntax here.
try:
    agent = create_agent(model, tools=tools)
    print("Agent created successfully:", agent)
except Exception as e:
    print(f"An error occurred while creating the agent: {e}")
    print("Note: 'create_agent' generic function might require specific arguments or might be deprecated/custom.")
    print("Common alternatives include 'create_openai_functions_agent' or 'initialize_agent'.")
