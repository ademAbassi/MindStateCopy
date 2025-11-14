from datetime import time
from dotenv import load_dotenv
import os
import uuid
from pathlib import Path
from typing import Dict

from langchain_openai import ChatOpenAI
from langchain.agents import create_agent

from langchain_core.messages import HumanMessage, AIMessage

from src.agents.hrinsightagent.agent_core.tools import (read_financial_file, calculate_financial_kpis, generate_pdf_report)

import sys
from dataclasses import dataclass


load_dotenv(dotenv_path=Path(__file__).resolve().parents[4] / ".env")

#AI_ROOT = Path(__file__).resolve().parents[4]  
#sys.path.insert(0, str(AI_ROOT))

#load_dotenv(dotenv_path=AI_ROOT / ".env")


openai_api_key = os.getenv("OPENAI_API_KEY_INSIGHT")
if not openai_api_key:
    raise RuntimeError("OPENAI_API_KEY_INSIGHT not set")

llm = ChatOpenAI(model="gpt-4o-mini", temperature=0, api_key=openai_api_key)

from src.agents.hrinsightagent.agent_core.tools import read_financial_file, calculate_financial_kpis, generate_pdf_report
tools = [read_financial_file, calculate_financial_kpis, generate_pdf_report]

@dataclass
class Context:  
    user_role: str = "user"

system_prompt = (
    "You are a Financial Analyst.\n"
    "Use the full absolute path given in the input.\n"
    "Sequence:\n"
    "1. read_financial_file\n"
    "2. calculate_financial_kpis\n"
    "3. generate_pdf_report → returns path in HRINSIGHT_PDF_PATH"
)

agent = create_agent(
    llm,
    tools,
    system_prompt=system_prompt,
)

CAPTURED_KPIS = {}

def run_agent_from_input(
    file_path: str,
    report_title: str = "Financial Report",
    output_dir: Path | str = Path("outputs/reports"),
) -> Dict[str, object]:
    """
    Synchronous version – no streaming, no async.
    Returns: pdf_path, kpis, output
    """
    global CAPTURED_KPIS
    CAPTURED_KPIS = {}  

    abs_input = Path(file_path).resolve()
    if not abs_input.is_file():
        raise FileNotFoundError(f"Input file not found: {abs_input}")

    out_dir = Path(output_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    safe_title = "".join(c if c.isalnum() else "_" for c in report_title)
    pdf_name = f"{uuid.uuid4().hex[:12]}_{safe_title}.pdf"
    pdf_path = out_dir / pdf_name

    # Set env var for tool
    os.environ["HRINSIGHT_PDF_PATH"] = str(pdf_path)

    user_input = (
        f"Read the financial file at this EXACT path: {abs_input}\n"
        f"Calculate all possible KPIs.\n"
        f"Generate a PDF report titled '{report_title}'."
    )
    print(f"[AGENT] Input: {abs_input} → PDF: {pdf_path}")

    # Build messages
    messages = [HumanMessage(content=user_input)]

    # === SYNCHRONOUS INVOKE ===
    try:
        response = agent.invoke({"messages": messages})
    except Exception as e:
        raise RuntimeError(f"Agent failed during execution: {e}")

    # Extract final LLM message
    final_messages = response.get("messages", [])
    output = ""
    if final_messages:
        last_msg = final_messages[-1]
        if isinstance(last_msg, AIMessage):
            output = last_msg.content

    # === Wait for PDF to appear  ===
    max_wait = 30
    for _ in range(max_wait):
        if pdf_path.is_file():
            break
        time.sleep(1)
    else:
        raise RuntimeError(f"PDF not generated in {max_wait}s: {pdf_path}")

    return {
        "output": output,
        "pdf_path": str(pdf_path),
        "kpis": CAPTURED_KPIS.copy(),  
    }



if __name__ == "__main__":
    FILE_PATH = r"C:\Users\Yesmine KHLIFA\project\MindState\app\ai\src\agents\hrinsightagent\test_transactions_libya_2025.xlsx"
    REPORT_TITLE = "Financial Report"

    try:
        result = run_agent_from_input(
            file_path=FILE_PATH,
            report_title=REPORT_TITLE,
            output_dir=Path("outputs/reports")
        )
        print("\n" + "="*50)
        print("AGENT EXECUTION SUCCESSFUL")
        print("="*50)
        print(f"PDF Generated: {result['pdf_path']}")
        print(f"KPIs: {result['kpis']}")
        print(f"LLM Output: {result['output']}")
    except Exception as e:
        print(f"\nAGENT FAILED: {e}")
        import traceback
        traceback.print_exc()


