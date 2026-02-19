# ai/src/agents/insight_agent/streaming.py
from typing import Generator
from langchain.messages import AIMessageChunk

from ...utils.logger import log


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
            
            # Yield tool results (e.g., chart links)
            elif stream_mode == "updates":
                for node_name, result in data.items():
                    if isinstance(result, dict) and "messages" in result:
                        last_msg = result["messages"][-1]
                        if hasattr(last_msg, "content") and any(x in last_msg.content for x in ["✅", "URL", "View"]):
                            yield f"data: \n\n{last_msg.content}\n\n"
    except Exception as e:
        log.error("Error during streaming: %s", e)
        yield f"data: Error: {str(e)}\n\n"
    
    log.debug("Streaming completed")
