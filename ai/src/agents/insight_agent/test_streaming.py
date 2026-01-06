"""
Terminal test for run_insight_agent()
Run with:
    pipenv run python ai/src/agents/insight_agent/test_run_stream.py
"""
from dotenv import load_dotenv
from pathlib import Path
import os

ENV_PATH = Path("C:/Users/msi/app/ai/.env")
load_dotenv(dotenv_path=ENV_PATH)


from ai.src.agents.insight_agent.agent import run_insight_agent


def main():
    question = "Compare the telephone operators in Tunisia"


    result = run_insight_agent(question)

    print(result)

    print("\n========= DONE =========\n")


if __name__ == "__main__":
    main()
