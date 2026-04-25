"""Provider-agnostic LLM client (Nebius Token Factory by default, OpenAI fallback).

Lazy-initialized: the OpenAI clients are not built at import time, so the FastAPI
app can boot even if NEBIUS_API_KEY is not yet set in the environment.
"""
from __future__ import annotations
import logging
from openai import OpenAI, AsyncOpenAI

from ..config import settings

logger = logging.getLogger("amennet.llm_client")

_sync_client: OpenAI | None = None
_async_client: AsyncOpenAI | None = None


def _build_sync() -> OpenAI:
    provider = settings.llm_provider.lower()
    if provider == "nebius":
        if not settings.nebius_api_key:
            raise RuntimeError("NEBIUS_API_KEY missing for amennet agent")
        logger.info(f"[amennet] Using Nebius Token Factory | model={settings.nebius_model}")
        return OpenAI(api_key=settings.nebius_api_key, base_url=settings.nebius_base_url)
    if provider == "openai":
        if not settings.openai_api_key:
            raise RuntimeError("OPENAI_API_KEY missing for amennet agent")
        return OpenAI(api_key=settings.openai_api_key)
    raise ValueError(f"Unsupported provider: {provider}")


def _build_async() -> AsyncOpenAI:
    provider = settings.llm_provider.lower()
    if provider == "nebius":
        if not settings.nebius_api_key:
            raise RuntimeError("NEBIUS_API_KEY missing for amennet agent")
        return AsyncOpenAI(api_key=settings.nebius_api_key, base_url=settings.nebius_base_url)
    if provider == "openai":
        if not settings.openai_api_key:
            raise RuntimeError("OPENAI_API_KEY missing for amennet agent")
        return AsyncOpenAI(api_key=settings.openai_api_key)
    raise ValueError(f"Unsupported provider: {provider}")


def get_sync_client() -> OpenAI:
    global _sync_client
    if _sync_client is None:
        _sync_client = _build_sync()
    return _sync_client


def get_async_client() -> AsyncOpenAI:
    global _async_client
    if _async_client is None:
        _async_client = _build_async()
    return _async_client


def current_model() -> str:
    if settings.llm_provider.lower() == "nebius":
        return settings.nebius_model
    return "gpt-4o-mini"


# Backward-compat module-level proxies that lazily resolve on first attribute access.
class _LazyProxy:
    def __init__(self, getter):
        self._getter = getter

    def __getattr__(self, item):
        return getattr(self._getter(), item)


client_sync = _LazyProxy(get_sync_client)
client_async = _LazyProxy(get_async_client)
