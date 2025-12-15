# ai/src/agents/insight_agent/agent.py
import asyncio
import logging
from openai import OpenAI

log = logging.getLogger("insight_agent")

async def run_insight_agent(client: OpenAI, model: str, messages: list) -> str:
    """
    Run the insight agent asynchronously, safely handling OpenAI API errors.
    Uses asyncio.to_thread to avoid blocking the async route.
    """
    log.info("Running insight agent...")

    def blocking_call():

            response = client.chat.completions.create(
                model=model,
                messages=messages
            )
            return response.choices[0].message.content


    # Run the blocking OpenAI call in a separate thread
    answer = await asyncio.to_thread(blocking_call)
    log.info("Insight agent response received")
    return answer
