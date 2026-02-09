import os
import sys
from dotenv import load_dotenv
from langchain_openai import ChatOpenAI
from langchain.agents import create_agent
from langchain_core.messages import HumanMessage

from prompts import SYSTEM_PROMPT

import os
load_dotenv()
TAVILY_API_KEY = os.getenv("TAVILY_API_KEY_INSIGHT_AGENT")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT")


def run_agent(query: str):
    """Runs the agent with the given query."""

    # Check for API keys
    if not os.getenv("OPENAI_API_KEY"):
        print("Error: OPENAI_API_KEY not found in .env file.")
        return
    if not os.getenv("TAVILY_API_KEY"):
        print("Error: TAVILY_API_KEY not found in .env file.")
        return

    # Initialize LLM
    # Note: version 1.2.7 seems to handle model strings directly or via ChatOpenAI
    llm = ChatOpenAI(model="gpt-4.1-mini", temperature=0)

    # Get tools
    from tools import web_search
    tools = [web_search]

    # Create Agent (this returns a compiled LangGraph)
    agent = create_agent(
        model=llm,
        tools=tools,
        system_prompt=SYSTEM_PROMPT
    )

    # Run
    print(f"\n--- Testing Agent with query: {query} ---\n")

    # LangGraph-based agents expect a messages list in the state
    inputs = {"messages": [HumanMessage(content=query)]}

    # Invoke the graph
    result = agent.invoke(inputs)

    # The output message is the last one in the messages list
    final_response = result["messages"][-1].content

    print("\n--- Agent Response ---\n")
    print(final_response)
    print("\n--- End of Response ---\n")


if __name__ == "__main__":
    query = " ".join(sys.argv[1:])
    run_agent(query)

