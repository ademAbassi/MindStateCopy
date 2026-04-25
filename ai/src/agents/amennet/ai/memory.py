"""Conversation memory — keeps last N turns per session.

Prod: Redis with TTL. Dev: in-process dict.
"""
from __future__ import annotations
from collections import defaultdict, deque


MAX_HISTORY = 20  # last 20 turns (user+assistant)


class ConversationMemory:
    def __init__(self) -> None:
        self._store: dict[str, deque] = defaultdict(lambda: deque(maxlen=MAX_HISTORY))

    def append(self, session_id: str, message: dict) -> None:
        self._store[session_id].append(message)

    def get(self, session_id: str) -> list[dict]:
        return list(self._store[session_id])

    def clear(self, session_id: str) -> None:
        if session_id in self._store:
            del self._store[session_id]


memory = ConversationMemory()
