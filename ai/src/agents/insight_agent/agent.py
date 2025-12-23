import os
import logging
from dotenv import load_dotenv

from langchain_openai import ChatOpenAI
from langchain.tools import tool
from langchain_tavily import TavilySearch
from langchain.agents import create_agent
from langchain_core.prompts import ChatPromptTemplate

# =====================================================
# ENV
# =====================================================
load_dotenv(
    dotenv_path=os.path.join(os.path.dirname(__file__), "../../.env")
)

log = logging.getLogger("insight_agent")

# =====================================================
# LLM (STRICT / DETERMINISTIC)
# =====================================================
def get_llm():
    return ChatOpenAI(
        model="gpt-4o-mini",
        temperature=0.0,
        streaming=False,
        openai_api_key=os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT"),
    )

# =====================================================
# SINGLE TOOL (WEB SEARCH + SUMMARY)
# =====================================================
@tool
def web_search_and_summarize(question: str) -> str:
    """
    Search the web using Tavily and summarize ONLY the information found.
    """

    tavily = TavilySearch(
        topic="general",
        search_depth="advanced",
        time_range="year",
        include_answer=False,
        include_raw_content=True,
        include_images=False,
    )

    results = tavily.run(question)

    raw_results = []
    if isinstance(results, dict) and "results" in results:
        raw_results = results["results"]
    elif isinstance(results, list):
        raw_results = results

    if not raw_results:
        return (
            "No relevant web results were found for this question. "
            "Therefore, no factual answer can be provided."
        )

    sources = []
    for r in raw_results:
        content = (r.get("content") or "").strip()
        if content:
            sources.append(
                f"""
TITLE: {r.get('title', '')}
URL: {r.get('url', '')}
CONTENT:
{content[:1500]}
"""
            )

    llm = get_llm()

    # =================================================
    # 🔒 BUSINESS PROMPT (WEB-ONLY FACTUAL ANSWERING)
    # =================================================
    prompt = f"""
    You are a very expert evidence-extraction web research agent.

TASK TYPE:
Factual extraction with evidence requirement.

ABSOLUTE RULES:
- Use ONLY the web sources provided below
- Use NO prior knowledge
- Do NOT infer or generalize
- A company may be listed ONLY IF:
  - It is explicitly described as a competitor of the target company
  - OR the source explicitly compares it against the target company

EVIDENCE REQUIREMENT:
- EACH listed competitor MUST include:
  - The company name
  - A direct quote from the source proving competition

DECISION LOGIC:
- If NO explicit competitor statements exist, output EXACTLY:
  "The provided web sources do not explicitly list competitors for this company."

OUTPUT FORMAT:
- Bullet points only
- Format:
  - Company Name — "exact quote"

LANGUAGE:
ENGLISH ONLY

USER QUESTION:
{question}

WEB SOURCES:
{''.join(sources)}

TASK:
Extract ONLY explicit competitor statements with proof.

    """

    return llm.invoke(prompt).content


# =====================================================
# AGENT SYSTEM PROMPT (ALIGNED WITH TOOL PROMPT)
# =====================================================
agent_prompt = """
You are a STRICT web research agent.

ABSOLUTE RULES:
- You MUST use the web_search_and_summarize tool to answer every user question
- You are NOT allowed to answer from your own knowledge
- The tool output is AUTHORITATIVE and FINAL


TASK:
Call the web_search_and_summarize tool with the user question and return exactly what it produces.


"""


# =====================================================
# AGENT FACTORY (create_agent)
# =====================================================
def get_insight_agent():
    llm = get_llm()

    tools = [web_search_and_summarize]

    agent = create_agent(
        model=llm,
        tools=tools,
        system_prompt=agent_prompt,
    )

    # 🔒 CRITICAL: disable post-processing reasoning
    agent.return_intermediate_steps = False

    return agent


# =====================================================
# ENTRY POINT
# =====================================================
from langchain.messages import HumanMessage

def run_insight_agent(question: str) -> str:
    agent = get_insight_agent()

    result = agent.invoke(
        {"messages": [HumanMessage(question)]}
    )

    # ✅ ABSOLUTE PRIORITY: tool output
    if isinstance(result, dict):
        for key in ["output_text", "final"]:
            if key in result:
                return result[key]

        if "messages" in result:
            for m in reversed(result["messages"]):
                if m.type == "tool":
                    return m.content

            return result["messages"][-1].content

    if hasattr(result, "content"):
        return result.content

    raise ValueError(f"Unexpected agent result format: {result}")
