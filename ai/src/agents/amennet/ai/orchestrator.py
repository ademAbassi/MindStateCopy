"""Orchestrator — the brain.

Flow per user message:
1. Detect language
2. Build system prompt (base + user context + proactive events)
3. Call LLM with tool-calling enabled (streaming optional)
4. Loop while the LLM requests tool calls (max N iterations)
5. Stream final assistant text back to caller
6. Log every tool call to audit trail

Uses OpenAI-compatible API (Nebius Token Factory → Qwen).
"""
from __future__ import annotations
import json
import logging
from typing import AsyncIterator

from ..ai.llm_client import client_async, current_model
from ..ai.prompts import build_system_prompt
from ..ai.tools import openai_tool_list, tool_by_name
from ..ai.memory import memory
from ..core.i18n import detect_language
from ..core.audit import audit_log
from ..core.security import requires_step_up
from ..banking import _load

logger = logging.getLogger("orchestrator")

MAX_TOOL_ITERATIONS = 6


class Orchestrator:
    def __init__(self) -> None:
        self._users = _load("users.json")

    async def stream_chat(
        self,
        user_id: str,
        session_id: str,
        user_message: str,
        proactive_events: list[dict] | None = None,
    ) -> AsyncIterator[dict]:
        """Yields SSE events: {type, data}.

        Event types:
        - language : detected lang
        - tool_call : name, args
        - tool_result : name, result_summary
        - delta : text chunk
        - done : final
        - error : error
        """
        user = self._users.get(user_id, {"user_id": user_id, "full_name": "Client"})

        lang = detect_language(user_message)
        yield {"type": "language", "data": {"lang": lang}}

        audit_log.log(user_id, session_id, "chat.user_message",
                      {"length": len(user_message), "lang": lang})

        memory.append(session_id, {"role": "user", "content": user_message})

        messages: list[dict] = [
            {"role": "system", "content": build_system_prompt(user, lang, proactive_events)},
        ]
        messages.extend(memory.get(session_id))

        tools_schema = openai_tool_list()

        for iteration in range(MAX_TOOL_ITERATIONS):
            # Accumulators for the streamed response
            content_acc = ""
            tool_calls_acc: dict[int, dict] = {}
            finish_reason: str | None = None

            try:
                stream = await client_async.chat.completions.create(
                    model=current_model(),
                    messages=messages,
                    tools=tools_schema,
                    tool_choice="auto",
                    temperature=0.3,
                    max_tokens=2048,
                    stream=True,
                )
                async for chunk in stream:
                    if not chunk.choices:
                        continue
                    choice0 = chunk.choices[0]
                    delta = choice0.delta
                    if choice0.finish_reason:
                        finish_reason = choice0.finish_reason

                    # Stream text content as it arrives
                    if delta and delta.content:
                        content_acc += delta.content
                        yield {"type": "delta", "data": {"text": delta.content}}

                    # Accumulate tool calls (may arrive across multiple chunks)
                    if delta and delta.tool_calls:
                        for tc in delta.tool_calls:
                            idx = tc.index
                            slot = tool_calls_acc.setdefault(idx, {"id": "", "name": "", "args": ""})
                            if tc.id:
                                slot["id"] = tc.id
                            if tc.function:
                                if tc.function.name:
                                    slot["name"] += tc.function.name
                                if tc.function.arguments:
                                    slot["args"] += tc.function.arguments
            except Exception as e:
                logger.exception("LLM call failed")
                audit_log.log(user_id, session_id, "llm.error", {"err": str(e)}, status="error")
                yield {"type": "error", "data": {"message": "Désolé, le service est momentanément indisponible."}}
                return

            # Did the model decide to call tools?
            if tool_calls_acc:
                ordered = [tool_calls_acc[k] for k in sorted(tool_calls_acc.keys())]
                messages.append({
                    "role": "assistant",
                    "content": content_acc,
                    "tool_calls": [
                        {"id": tc["id"], "type": "function",
                         "function": {"name": tc["name"], "arguments": tc["args"]}}
                        for tc in ordered
                    ],
                })

                for tc in ordered:
                    name = tc["name"]
                    try:
                        args = json.loads(tc["args"] or "{}")
                    except json.JSONDecodeError:
                        args = {}

                    yield {"type": "tool_call", "data": {"name": name, "args": args}}

                    tool = tool_by_name(name)
                    if not tool:
                        result = {"error": f"Tool inconnu : {name}"}
                    else:
                        needs_stepup, reason = requires_step_up(name, args)
                        try:
                            result = tool.handler(user_id=user_id, **args)
                        except TypeError as e:
                            result = {"error": f"Arguments invalides : {e}"}
                        except Exception as e:
                            logger.exception(f"Tool {name} failed")
                            result = {"error": "Erreur lors de l'exécution"}

                    audit_log.log(user_id, session_id, "tool.call",
                                  {"tool": name, "args": args, "result_ok": "error" not in result},
                                  status="success" if "error" not in result else "error")

                    yield {"type": "tool_result", "data": {"name": name, "result": result}}

                    messages.append({
                        "role": "tool",
                        "tool_call_id": tc["id"],
                        "content": json.dumps(result, ensure_ascii=False, default=str),
                    })
                continue

            # Final assistant text — already streamed via deltas
            memory.append(session_id, {"role": "assistant", "content": content_acc})

            audit_log.log(user_id, session_id, "chat.assistant_reply",
                          {"length": len(content_acc), "iterations": iteration + 1})

            yield {"type": "done", "data": {"iterations": iteration + 1, "lang": lang}}
            return

        yield {"type": "error", "data": {"message": "Trop d'itérations d'outils. Reformulez votre demande."}}


orchestrator = Orchestrator()
