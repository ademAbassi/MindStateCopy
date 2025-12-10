# ai/src/agents/insight_agent/agent.py
from openai import OpenAI


def run_insight_agent(client: OpenAI, model: str, messages: list[dict]) -> str:
    """ Run the insight agent with a single OpenAI API call """
    try:
        response = client.responses.create(
            model=model,
            input=messages,
            tools=[{"type": "web_search_preview"}],
        )

        # Extract response text
        output_text = getattr(response, "output_text", None)
        if output_text:
            return output_text
        
        # Fallback: extract from output array
        if hasattr(response, "output"):
            for out in response.output:
                if hasattr(out, "content"):
                    for c in out.content:
                        if getattr(c, "type", "") == "output_text":
                            return c.text or ""
        
        return "No response generated."
        
    except Exception as e:
        return f"Error: {str(e)}"
