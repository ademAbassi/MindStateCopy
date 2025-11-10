from langchain_openai import ChatOpenAI
from langchain.agents import create_tool_calling_agent, AgentExecutor
from langchain import hub
from openai import OpenAI  
from dotenv import load_dotenv  
from ai.src.Agents.HRInsightAgent.tools import read_hr_excel , calculate_hr_kpis , generate_pdf_report
import os

load_dotenv()  

openai_api_key = os.getenv("OPENAI_API_KEY")
llm = ChatOpenAI(model="gpt-4o-mini", temperature=0, api_key=openai_api_key)

tools = [read_hr_excel, calculate_hr_kpis ,generate_pdf_report]

from langchain.prompts import ChatPromptTemplate

prompt = ChatPromptTemplate.from_messages([
    ("system", "You are an HR analyst. Use tools in sequence. Always pass the exact output from one tool to the next."),
    ("placeholder", "{chat_history}"),
    ("human", "{input}"),
    ("placeholder", "{agent_scratchpad}"),
])
agent = create_tool_calling_agent(llm, tools, prompt)
agent_executor = AgentExecutor(
    agent=agent,
    tools=tools,
    verbose=True,
    return_intermediate_steps=True  
)
# if __name__ == "__main__":
#     resp = agent_executor.invoke({
#         "input": "Read the HR file hr_test.xlsx and give me the KPIS you can calculate from this file and generate a report. "
#     })
#     final_output = resp["output"]
#     print("\nFinal Answer:\n", final_output)

   


    