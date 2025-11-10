from langchain_openai import ChatOpenAI
from langchain.agents import create_tool_calling_agent, AgentExecutor
from langchain import hub
from openai import OpenAI  
from dotenv import load_dotenv  
import os
import sys

from ai.src.Agents.HRInsightAgent.agent_core.tools_f import read_financial_file , calculate_financial_kpis ,generate_pdf_report

load_dotenv()  

openai_api_key = os.getenv("OPENAI_API_KEY")
llm = ChatOpenAI(model="gpt-4o-mini", temperature=0, api_key=openai_api_key)

tools = [read_financial_file , calculate_financial_kpis ,generate_pdf_report]

from langchain.prompts import ChatPromptTemplate

# prompt = ChatPromptTemplate.from_messages([
#     ("system", "You are a Financial analyst. Use tools in sequence. Always pass the exact output from one tool to the next."),
#     ("placeholder", "{chat_history}"),
#     ("human", "{input}"),
#     ("placeholder", "{agent_scratchpad}"),
# ])

prompt = ChatPromptTemplate.from_messages([
    (
        "system",
        "You are a Financial Analyst. "
        "The user will give you a FULL FILE PATH. "
        "Use it EXACTLY in `read_financial_file` tool. "
        "NEVER use relative paths. "
        "Sequence:\n"
        "1. read_financial_file → with full path\n"
        "2. calculate_financial_kpis\n"
        "3. generate_pdf_report"
    ),
    ("placeholder", "{chat_history}"),
    ("human", "{input}"),
    ("placeholder", "{agent_scratchpad}"),
]) 

agent = create_tool_calling_agent(llm, tools, prompt)
agent_executor = AgentExecutor(
    agent=agent,
    tools=tools,
    verbose=True,
    return_intermediate_steps=True ,
    handle_parsing_errors=True
)


# if __name__ == "__main__":

#     FILE_PATH = r"C:\Users\MSI\project\MindState\app\ai\src\Agents\HRInsightAgent\test_transactions_libya_2025.xlsx"

#     # Make sure the file exists
#     if not os.path.exists(FILE_PATH):
#         raise FileNotFoundError(f"File not found at: {FILE_PATH}")

#     user_input = (
#         f"Read the financial file at this EXACT path: {FILE_PATH}\n"
#         "Calculate all possible KPIs.\n"
#         "Generate a PDF report titled 'Q4 2025 Financial Report'."
#     )

#     print(f"Using file: {FILE_PATH}\n")
#     resp = agent_executor.invoke({"input": user_input})

#     print("\n" + "="*60)
#     print("FINAL ANSWER")
#     print("="*60)
#     print(resp["output"])

# agent_f.py — ADD THIS FUNCTION AT THE END

def run_agent_from_input(file_path: str, report_title: str = "Financial Report") -> dict:
    """
    Runs the agent with a file path and returns PDF path + KPIs.
    Used by FastAPI.
    """
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"File not found: {file_path}")

    user_input = (
        f"Read the financial file at this EXACT path: {file_path}\n"
        f"Calculate all possible KPIs.\n"
        f"Generate a PDF report titled '{report_title}'."
    )

    print(f"[AGENT] Processing: {file_path}")
    resp = agent_executor.invoke({"input": user_input})

    pdf_path = "outputs/financial_kpi_report.pdf"  # ← Update if dynamic

    return {
        "output": resp["output"],
        "pdf_path": pdf_path,
        "kpis": {} 
    }



    