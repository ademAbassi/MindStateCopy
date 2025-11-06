from langchain_openai import ChatOpenAI
from langchain.agents import create_react_agent, AgentExecutor
from langchain import hub

from openai import OpenAI  
from dotenv import load_dotenv  
from tools import read_hr_excel , calculate_hr_kpis
import os

load_dotenv()  

openai_api_key = os.getenv("OPENAI_API_KEY")
llm = ChatOpenAI(model="gpt-4o-mini", temperature=0, api_key=openai_api_key)

tools = [read_hr_excel, calculate_hr_kpis]

REACT_PROMPT = """Answer the following questions as best you can. You have access to the following tools:

{tools}

Use the following format:

Question: the input question you must answer
Thought: you should always think about what to do
Action: the action to take, must be one of [{tool_names}]
Action Input: the input to the action
Observation: the result of the action
... (this Thought/Action/Observation can repeat N times)
Thought: I now know the final answer
Final Answer: the final answer to the original input question

Begin!

Question: {input}
{agent_scratchpad}
"""
from langchain.prompts import PromptTemplate

prompt = PromptTemplate.from_template(REACT_PROMPT)


agent = create_react_agent(llm, tools, prompt)
agent_executor = AgentExecutor(agent=agent, tools=tools, verbose=True)

if __name__ == "__main__":
    resp = agent_executor.invoke({
        "input": "Read the HR file at data/hr_test_october_2025.xlsx and give me the KPIS you can calculate from this file "
    })
    print("\nFinal answer:\n", resp["output"])