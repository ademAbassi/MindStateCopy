# ai/src/agents/insight_agent/streaming.py

from typing import Generator, Callable, Optional
from langchain.messages import AIMessageChunk


def streaming(
        agent,
        messages: list,
        emit_callback: Optional[Callable[[str], None]] = None
) -> Generator[str, None, None]:
    """
    Args:
        agent: LangChain agent with stream() method
        messages: List of messages to send, e.g., [{"role": "user", "content": "Hello"}]
        emit_callback: Optional callback for non-SSE streaming (e.g., WebSocket)

    Yields:
        Strings formatted as `data: ...\n\n` for StreamingResponse.
        Only yields AI text responses, no tool notifications.
    """

    for stream_mode, data in agent.stream(
            {"messages": messages},
            stream_mode=["messages", "updates"],
    ):
        if stream_mode == "messages":
            token, metadata = data
            if isinstance(token, AIMessageChunk) and token.text:
                chunk = f"data: {token.text}\n\n"
                if emit_callback:
                    emit_callback(token.text)
                yield chunk