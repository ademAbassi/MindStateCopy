import json
import logging
import re
from datetime import datetime
from openai import OpenAI

from ai.src.agents.insight_agent.tools import DataCleaner, WebSearchTool, CollectedData

logger = logging.getLogger(__name__)

AGENT_SYSTEM_PROMPT = """
You are an autonomous research agent.

Your mission:
- Understand the user's question deeply.
- Decide on your OWN what actions to take.
- You may trigger web searches ANY TIME you need.
- You decide the number of searches, topics, and sources required.
- You MUST think step-by-step and refine your plan as you learn new information.
- You are NOT limited by a fixed workflow.

Tools you can use:
1. Web Search Tool
2. Text cleaning
3. Your reasoning ability

Output Format (JSON only, strictly follow this):
{
  "action": "search" | "final_answer",
  "query": "...",        # present ONLY if action=search
  "final_answer": "..."  # present ONLY if action=final_answer
}

Example valid outputs:
{"action": "search", "query": "Top AI companies in France"}
{"action": "final_answer", "final_answer": "Here is the complete summary..."}
"""

class AutonomousInsightAgent:

    def __init__(self, api_key: str, model_name: str):
        self.client = OpenAI(api_key=api_key)
        self.model = model_name
        self.cleaner = DataCleaner()
        self.web = WebSearchTool(self.client, model_name)

    def think(self, messages: list) -> str:
        """Call the reasoning model"""
        try:
            resp = self.client.chat.completions.create(
                model=self.model,
                messages=messages,
                temperature=0.2
            )
            return resp.choices[0].message.content
        except Exception as e:
            return json.dumps({
                "action": "final_answer",
                "final_answer": f"❌ Reasoning error: {e}"
            })

    def parse_json(self, text: str) -> dict:
        """
        Parse JSON from LLM output in a tolerant way.
        Extracts the first {...} block.
        """
        match = re.search(r"\{[\s\S]*\}", text)
        if not match:
            return None
        try:
            return json.loads(match.group())
        except Exception:
            return None

    def run(self, user_input: str):
        history = [
            {"role": "system", "content": AGENT_SYSTEM_PROMPT},
            {"role": "user", "content": user_input}
        ]

        search_results = []

        while True:
            agent_decision_raw = self.think(history)
            decision = self.parse_json(agent_decision_raw)

            if not decision:
                return f"❌ Invalid agent decision format:\n{agent_decision_raw}"

            action = decision.get("action")

            if action == "search":
                query = decision.get("query", "")
                if not query:
                    return "❌ Agent attempted a search with an empty query."

                logger.info(f"🔎 Autonomous Search: {query}")

                results = self.web.search(query)
                cleaned_sources = []

                for item in results:
                    cleaned_text = self.cleaner.clean_text(item["content"])
                    cleaned_sources.append({
                        "url": item["url"],
                        "title": item["title"],
                        "content": cleaned_text,
                        "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
                    })

                search_results.extend(cleaned_sources)

                # Feed back the results into agent memory
                history.append({
                    "role": "user",
                    "content": json.dumps({
                        "search_query": query,
                        "results": cleaned_sources
                    })
                })

                continue

            elif action == "final_answer":
                return decision.get("final_answer", "❌ Empty final answer.")

            else:
                return f"❌ Unknown action: {action}"
