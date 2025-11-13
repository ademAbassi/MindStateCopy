from dotenv import load_dotenv
import os
import uuid
from pathlib import Path
from typing import Dict

from langchain_openai import ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from langchain.agents import initialize_agent, AgentType 
from langchain.chat_models import ChatOpenAI  


load_dotenv(dotenv_path=Path(__file__).resolve().parents[4] / ".env")
openai_api_key = os.getenv("OPENAI_API_KEY_INSIGHT")
if not openai_api_key:
    raise RuntimeError("OPENAI_API_KEY_INSIGHT not set")

llm = ChatOpenAI(model="gpt-4o-mini", temperature=0, api_key=openai_api_key)

# Import tools
from .tools import read_financial_file, calculate_financial_kpis, generate_pdf_report
tools = [read_financial_file, calculate_financial_kpis, generate_pdf_report]

# Prompt
prompt = ChatPromptTemplate.from_messages([
    ("system",
     "You are a Financial Analyst.\n"
     "Use the full absolute path given in the input.\n"
     "Sequence:\n"
     "1. read_financial_file\n"
     "2. calculate_financial_kpis\n"
     "3. generate_pdf_report → returns path in HRINSIGHT_PDF_PATH"),
    ("placeholder", "{chat_history}"),
    ("human", "{input}"),
    ("placeholder", "{agent_scratchpad}"),
])

from langchain.agents import initialize_agent, AgentType

agent_executor = initialize_agent(
    tools=tools,
    llm=llm,
    agent=AgentType.OPENAI_FUNCTIONS, 
    verbose=True,
    return_intermediate_steps=True
)



def run_agent_from_input(
    file_path: str,
    report_title: str = "Financial Report",
    output_dir: Path | str = Path("outputs/reports"),  
) -> Dict[str, object]:
    """
    Public entry point. Returns:
      - pdf_path: absolute path to generated PDF
      - kpis: dict of KPIs
      - output: LLM final answer
    """
    abs_input = Path(file_path).resolve()
    if not abs_input.is_file():
        raise FileNotFoundError(f"Input file not found: {abs_input}")

    out_dir = Path(output_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    # Unique, safe PDF name
    safe_title = "".join(c if c.isalnum() else "_" for c in report_title)
    pdf_name = f"{uuid.uuid4().hex[:12]}_{safe_title}.pdf"
    pdf_path = out_dir / pdf_name

    # Inject path for generate_pdf_report
    os.environ["HRINSIGHT_PDF_PATH"] = str(pdf_path)

    user_input = (
        f"Read the financial file at this EXACT path: {abs_input}\n"
        f"Calculate all possible KPIs.\n"
        f"Generate a PDF report titled '{report_title}'."
    )

    print(f"[AGENT] Input: {abs_input} → PDF: {pdf_path}")
    resp = agent_executor.invoke({"input": user_input})

    # Extract KPIs from intermediate steps
    kpis = {}
    for step in resp.get("intermediate_steps", []):
        action, output = step
        if action.tool == "calculate_financial_kpis":
            try:
                import json
                kpis = json.loads(output) if isinstance(output, str) else output
            except Exception:
                kpis = {"raw": output}
            break

    if not pdf_path.is_file():
        raise RuntimeError(f"PDF was not created: {pdf_path}")

    return {
        "output": resp["output"],
        "pdf_path": str(pdf_path),
        "kpis": kpis or {},
    }