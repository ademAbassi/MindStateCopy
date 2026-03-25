"""

Streams the agent's response token by token, including autonomous tool usage.
"""
from typing import Generator
from langchain.messages import AIMessageChunk

from .utils.logger import log


def streaming(agent, messages: list) -> Generator[str, None, None]:
    """
    Streams the CRM agent's response token by token.

    Args:
        agent: LangChain agent (with tools attached).
        messages: List of messages, e.g., [{"role": "user", "content": "..."}].

    Yields:
        SSE-formatted strings: "data: <chunk>\\n\\n"
    """
    log.debug("Starting CRM Agent streaming for %d messages", len(messages))

    try:
        for stream_mode, data in agent.stream(
            {"messages": messages},
            stream_mode=["messages", "updates"],
        ):
            # Stream user-facing text tokens
            if stream_mode == "messages":
                token, _metadata = data
                if isinstance(token, AIMessageChunk) and token.text:
                    yield f"data: {token.text}\n\n"

            # Yield tool results if they contain actionable content
            elif stream_mode == "updates":
                for node_name, result in data.items():
                    if isinstance(result, dict) and "messages" in result:
                        last_msg = result["messages"][-1]
                        if hasattr(last_msg, "content") and any(
                            x in last_msg.content
                            for x in ["CRITIQUE", "IMPORTANT", "Score:", "Email"]
                        ):
                            yield f"data: \n\n{last_msg.content}\n\n"

    except Exception as e:
        log.error("Error during CRM Agent streaming: %s", e)
        yield f"data: Erreur: {str(e)}\n\n"

    log.debug("CRM Agent streaming completed")
