# ai/src/agents/insight_agent/streaming.py
"""Streaming response handler for the Insight Agent."""

from typing import Generator
from langchain.messages import AIMessageChunk

from ai.src.agents.insight_agent.utils.logger import log


def streaming(agent, messages: list) -> Generator[str, None, None]:
    """
    Streams the agent's response token by token, including autonomous tool usage.

    Args:
        agent: LangChain agent (with tools attached).
        messages: List of messages to send, e.g., [{"role": "user", "content": "Hello"}].

    Yields:
        SSE-formatted strings: "data: <chunk>\n\n"
    """
    log.debug("Starting streaming response for %d messages", len(messages))

    try:
        # Fully autonomous agent execution + streaming
        for stream_mode, data in agent.stream(
                {"messages": messages},
                stream_mode=["messages", "updates"],
        ):
            # Only send the user-facing text chunks
            if stream_mode == "messages":
                token, _metadata = data
                if isinstance(token, AIMessageChunk) and token.text:
                    yield f"data: {token.text}\n\n"
    except Exception as e:
        log.error("Error during streaming: %s", e)
        yield f"data: Error: {str(e)}\n\n"
    
    log.debug("Streaming completed")
