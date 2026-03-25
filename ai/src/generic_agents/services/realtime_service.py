# ai/src/generic_agents/services/realtime_service.py
import asyncio
import base64
import json
import os
from typing import Any

import websockets
from fastapi import WebSocket, WebSocketDisconnect
from langchain_community.chat_message_histories import SQLChatMessageHistory

from ai.src.data.db import engine, get_db

from .chat_service_v2 import build_agent_context
from ..prompt import BasePrompts
from ..utils.logger import log

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

OPENAI_REALTIME_URL = "wss://api.openai.com/v1/realtime"
OPENAI_REALTIME_MODEL = "gpt-4o-realtime-preview"
OPENAI_API_KEY_REALTIME = os.getenv("OPENAI_API_KEY_REALTIME")

# Events that carry the final user transcript
_USER_TRANSCRIPT_EVENT = "conversation.item.input_audio_transcription.completed"
# Event that carries the final AI text response
_RESPONSE_DONE_EVENT = "response.done"
# Event for function calls
_FUNCTION_CALL_DONE_EVENT = "response.function_call_arguments.done"


# ---------------------------------------------------------------------------
# Session Configuration
# ---------------------------------------------------------------------------

def build_session_config(
    agent_base_prompt: str,
    model_name: str,
    enabled_tools: dict,
) -> dict:
    """
    Build the ``session.update`` payload for the OpenAI Realtime API.

    Args:
        agent_base_prompt: The agent's custom base prompt text.
        model_name: Display name of the model (used in the system prompt).
        enabled_tools: Dict of tool-enable booleans from the frontend, e.g.
            {"enable_web_search": True, "enable_code_interpreter": False, ...}
    """
    # Reuse the exact same prompt builder as text chat
    system_prompt = BasePrompts.build_system_prompt(
        custom_prompt=agent_base_prompt,
        enable_web_search=enabled_tools.get("enable_web_search", False),
        enable_code_interpreter=enabled_tools.get("enable_code_interpreter", False),
        enable_file_search=enabled_tools.get("enable_workspace_files", False),
        enable_github_mcp=enabled_tools.get("enable_github_mcp", False),
        enable_outlook_mcp=enabled_tools.get("enable_outlook_mcp", False),
        enable_teams_mcp=enabled_tools.get("enable_teams_mcp", False),
        enable_sharepoint_mcp=enabled_tools.get("enable_sharepoint_mcp", False),
        model_name=model_name,
    )

    # Build function definitions for enabled tools
    tools = _map_tools_to_realtime_format(enabled_tools)

    session_config: dict[str, Any] = {
        "type": "session.update",
        "session": {
            "modalities": ["text", "audio"],
            "instructions": system_prompt,
            "voice": "alloy",
            "input_audio_format": "pcm16",
            "output_audio_format": "pcm16",
            "input_audio_transcription": {
                "model": "whisper-1",
            },
            "turn_detection": {
                "type": "server_vad",
                "threshold": 0.5,
                "prefix_padding_ms": 300,
                "silence_duration_ms": 500,
            },
        },
    }

    if tools:
        session_config["session"]["tools"] = tools
        session_config["session"]["tool_choice"] = "auto"

    return session_config


def _map_tools_to_realtime_format(enabled_tools: dict) -> list[dict]:
    """
    Convert UI tool-enable flags into OpenAI Realtime API function definitions.
    Schemas mirror the LangChain tool definitions in tools/*.py.
    """
    tools: list[dict] = []

    # --- Toggleable tools (user enables from UI) ---

    if enabled_tools.get("enable_web_search"):
        tools.append({
            "type": "function",
            "name": "web_search",
            "description": (
                "Search the web for current, up-to-date information. "
                "Use this when you need recent news, facts, or data."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "The search query.",
                    },
                },
                "required": ["query"],
            },
        })

    if enabled_tools.get("enable_code_interpreter"):
        tools.append({
            "type": "function",
            "name": "code_interpreter",
            "description": (
                "Execute Python code for calculations, data analysis, "
                "or complex transformations."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "code": {
                        "type": "string",
                        "description": "The Python code to execute.",
                    },
                },
                "required": ["code"],
            },
        })

    # --- Always-on tools (same as text chat — email, teams, slack, github) ---

    tools.append({
        "type": "function",
        "name": "send_email",
        "description": (
            "Send an email using Microsoft Graph. "
            "Supports To, CC, and BCC recipients."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "to": {
                    "type": "string",
                    "description": "Recipient email address.",
                },
                "subject": {
                    "type": "string",
                    "description": "Email subject.",
                },
                "body": {
                    "type": "string",
                    "description": "Email body content.",
                },
                "cc": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "Optional list of CC recipients.",
                },
                "bcc": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "Optional list of BCC recipients.",
                },
            },
            "required": ["to", "subject", "body"],
        },
    })

    tools.append({
        "type": "function",
        "name": "send_teams_message",
        "description": (
            "Send a message to a Microsoft Teams channel. "
            "Requires the team ID and channel ID (GUIDs)."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "team_id": {
                    "type": "string",
                    "description": "The Microsoft Teams team ID (GUID).",
                },
                "channel_id": {
                    "type": "string",
                    "description": "The Teams channel ID (GUID).",
                },
                "message": {
                    "type": "string",
                    "description": "The message content to post.",
                },
                "subject": {
                    "type": "string",
                    "description": "Optional subject/title for the Teams message.",
                },
            },
            "required": ["team_id", "channel_id", "message"],
        },
    })

    tools.append({
        "type": "function",
        "name": "send_slack_message",
        "description": (
            "Post a message to a Slack channel. "
            "Requires the channel ID or name."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "channel": {
                    "type": "string",
                    "description": "The Slack channel ID (e.g. C01234ABCDE) or channel name (e.g. #general).",
                },
                "message": {
                    "type": "string",
                    "description": "The message text to post.",
                },
                "thread_ts": {
                    "type": "string",
                    "description": "Optional thread timestamp to reply in a thread.",
                },
            },
            "required": ["channel", "message"],
        },
    })

    tools.append({
        "type": "function",
        "name": "analyze_github_repository",
        "description": (
            "Analyze a GitHub repository to see its description, language, "
            "and root file structure."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "repository": {
                    "type": "string",
                    "description": "The GitHub repository URL or 'owner/repo' string.",
                },
            },
            "required": ["repository"],
        },
    })

    tools.append({
        "type": "function",
        "name": "create_github_pull_request",
        "description": (
            "Create a Pull Request on GitHub. "
            "Requires repository, title, and head branch."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "repository": {
                    "type": "string",
                    "description": "The GitHub repository (e.g. 'owner/repo' or full URL).",
                },
                "title": {
                    "type": "string",
                    "description": "The title of the Pull Request.",
                },
                "head": {
                    "type": "string",
                    "description": "The source branch name.",
                },
                "base": {
                    "type": "string",
                    "description": "The target branch name. Defaults to 'main'.",
                },
                "body": {
                    "type": "string",
                    "description": "The PR description.",
                },
            },
            "required": ["repository", "title", "head"],
        },
    })

    return tools


async def _execute_tool_call(name: str, arguments: str) -> str:
    """
    Execute a tool call from the Realtime API and return the result string.
    Dispatches to the same underlying functions used by the LangChain agent.
    """
    try:
        args = json.loads(arguments)
    except json.JSONDecodeError:
        return f"Error: invalid arguments JSON: {arguments}"

    try:
        if name == "web_search":
            from ..tools.web_search import web_search_func
            return web_search_func(query=args.get("query", ""))

        if name == "code_interpreter":
            from ..tools.code_interpreter import openai_code_interpreter
            return openai_code_interpreter(prompt=args.get("code", ""))

        if name == "send_email":
            from ..tools.email_tool import email_sender
            result = email_sender(
                to=args["to"],
                subject=args["subject"],
                body=args["body"],
                cc=args.get("cc"),
                bcc=args.get("bcc"),
            )
            return json.dumps(result) if isinstance(result, dict) else str(result)

        if name == "send_teams_message":
            from ..tools.teams_tool import teams_message_sender
            result = teams_message_sender(
                team_id=args["team_id"],
                channel_id=args["channel_id"],
                message=args["message"],
                subject=args.get("subject"),
            )
            return json.dumps(result) if isinstance(result, dict) else str(result)

        if name == "send_slack_message":
            from ..tools.slack_tool import slack_message_sender
            result = slack_message_sender(
                channel=args["channel"],
                message=args["message"],
                thread_ts=args.get("thread_ts"),
            )
            return json.dumps(result) if isinstance(result, dict) else str(result)

        if name == "analyze_github_repository":
            from ..tools.github_tool import github_repo_analyzer
            result = github_repo_analyzer(repository=args["repository"])
            return json.dumps(result) if isinstance(result, dict) else str(result)

        if name == "create_github_pull_request":
            from ..tools.github_tool import github_pr_creator
            result = github_pr_creator(
                repository=args["repository"],
                title=args["title"],
                head=args["head"],
                base=args.get("base", "main"),
                body=args.get("body", ""),
            )
            return json.dumps(result) if isinstance(result, dict) else str(result)

        return f"Unknown tool: {name}"

    except Exception as e:
        log.error(f"[REALTIME] Tool execution error for '{name}': {e}")
        return f"Error executing {name}: {str(e)}"


# ---------------------------------------------------------------------------
# DB Persistence (same table as text chat)
# ---------------------------------------------------------------------------

def _save_message(conversation_id: str, role: str, content: str) -> None:
    """
    Save a message to ``generic_agent_history`` using LangChain's
    ``SQLChatMessageHistory`` — identical to how text chat persists messages.

    Args:
        conversation_id: Maps to ``session_id`` in the DB.
        role: ``"human"`` or ``"ai"``.
        content: The text content of the message.
    """
    if not content or not content.strip():
        return

    history = SQLChatMessageHistory(
        session_id=conversation_id,
        connection=engine,
        table_name="generic_agent_history",
    )

    if role == "human":
        history.add_user_message(content)
    else:
        history.add_ai_message(content)

    log.info(
        f"[REALTIME] Saved {role} message to DB — "
        f"conversation={conversation_id}, length={len(content)}"
    )


# ---------------------------------------------------------------------------
# WebSocket Relay
# ---------------------------------------------------------------------------

async def run_realtime_session(
    client_ws: WebSocket,
    conversation_id: str,
    agent_base_prompt: str,
    model_name: str,
    enabled_tools: dict,
) -> None:
    """
    Main entry point: open the OpenAI Realtime WebSocket, send session config,
    and run the bidirectional relay until either side disconnects.
    """
    if not OPENAI_API_KEY_REALTIME:
        await client_ws.send_json({
            "type": "error",
            "error": "OPENAI_API_KEY_REALTIME is not configured on the server.",
        })
        return

    openai_url = f"{OPENAI_REALTIME_URL}?model={OPENAI_REALTIME_MODEL}"
    headers = {
        "Authorization": f"Bearer {OPENAI_API_KEY_REALTIME}",
        "OpenAI-Beta": "realtime=v1",
    }

    try:
        async with websockets.connect(
            openai_url,
            additional_headers=headers,
            max_size=2**24,  # 16 MB — audio chunks may be large
        ) as openai_ws:
            log.info(
                f"[REALTIME] Connected to OpenAI Realtime API — "
                f"conversation={conversation_id}"
            )

            # Send session configuration
            session_config = build_session_config(
                agent_base_prompt=agent_base_prompt,
                model_name=model_name,
                enabled_tools=enabled_tools,
            )
            await openai_ws.send(json.dumps(session_config))
            log.info(f"[REALTIME] Session configured — conversation={conversation_id}")

            # Inject conversation history
            try:
                # We need a brief DB session just to load history
                db = next(get_db())
                try:
                    history_messages = build_agent_context(conversation_id, db)
                    if history_messages:
                        log.info(f"[REALTIME] Injecting {len(history_messages)} history messages")
                        for msg in history_messages:
                            # Map LangChain message type to OpenAI Realtime role
                            role = "user" if msg.type == "human" else "assistant"
                            # If it's a SystemMessage (the summary), inject as assistant for context
                            if msg.type == "system":
                                role = "assistant"
                                
                            await openai_ws.send(json.dumps({
                                "type": "conversation.item.create",
                                "item": {
                                    "type": "message",
                                    "role": role,
                                    "content": [{"type": "input_text", "text": msg.content}]
                                }
                            }))
                finally:
                    db.close()
            except Exception as e:
                log.error(f"[REALTIME] Failed to inject history: {e}")

            # Run both relay directions concurrently
            await asyncio.gather(
                _relay_client_to_openai(client_ws, openai_ws, conversation_id),
                _relay_openai_to_client(openai_ws, client_ws, conversation_id),
            )

    except websockets.exceptions.ConnectionClosed as e:
        log.info(f"[REALTIME] OpenAI WebSocket closed: {e}")
    except WebSocketDisconnect:
        log.info(f"[REALTIME] Client disconnected — conversation={conversation_id}")
    except Exception as e:
        log.error(f"[REALTIME] Session error — conversation={conversation_id}: {e}")
        try:
            await client_ws.send_json({"type": "error", "error": str(e)})
        except Exception:
            pass


async def _relay_client_to_openai(
    client_ws: WebSocket,
    openai_ws: websockets.WebSocketClientProtocol,
    conversation_id: str,
) -> None:
    """
    Forward audio bytes from the browser to OpenAI.

    The browser sends raw PCM16 audio frames as binary WebSocket messages.
    We wrap them in the ``input_audio_buffer.append`` event format.
    """
    try:
        while True:
            data = await client_ws.receive()

            if "bytes" in data and data["bytes"]:
                # Binary message → raw audio
                audio_b64 = base64.b64encode(data["bytes"]).decode("ascii")
                await openai_ws.send(json.dumps({
                    "type": "input_audio_buffer.append",
                    "audio": audio_b64,
                }))

            elif "text" in data and data["text"]:
                # Text message → could be a client control event (e.g. commit)
                try:
                    client_event = json.loads(data["text"])
                    event_type = client_event.get("type", "")

                    if event_type == "input_audio_buffer.commit":
                        await openai_ws.send(json.dumps({
                            "type": "input_audio_buffer.commit",
                        }))
                    elif event_type == "response.create":
                        await openai_ws.send(json.dumps({
                            "type": "response.create",
                        }))
                    else:
                        # Forward other client events as-is
                        await openai_ws.send(data["text"])
                except json.JSONDecodeError:
                    pass

    except WebSocketDisconnect:
        log.info(f"[REALTIME] Client→OpenAI relay ended — conversation={conversation_id}")
    except Exception as e:
        log.error(f"[REALTIME] Client→OpenAI relay error: {e}")


async def _relay_openai_to_client(
    openai_ws: websockets.WebSocketClientProtocol,
    client_ws: WebSocket,
    conversation_id: str,
) -> None:
    """
    Forward events from OpenAI to the browser, with DB persistence.

    Key events we intercept for DB writes:
      - ``conversation.item.input_audio_transcription.completed``
        → user's speech transcription (save as HumanMessage)
      - ``response.done`` → full AI response (save as AIMessage)
      - ``response.function_call_arguments.done``
        → tool call from the model (execute + send result back)
    """
    try:
        async for raw_message in openai_ws:
            try:
                event = json.loads(raw_message)
            except json.JSONDecodeError:
                continue

            event_type = event.get("type", "")

            # ---- User speech transcript → save to DB ----
            if event_type == _USER_TRANSCRIPT_EVENT:
                transcript = event.get("transcript", "")
                if transcript.strip():
                    _save_message(conversation_id, "human", transcript)
                    log.info(
                        f"[REALTIME] User transcript saved — "
                        f"length={len(transcript)}"
                    )

            # ---- AI response completed → save to DB ----
            elif event_type == _RESPONSE_DONE_EVENT:
                response = event.get("response", {})
                output_items = response.get("output", [])
                for item in output_items:
                    if item.get("type") == "message" and item.get("role") == "assistant":
                        contents = item.get("content", [])
                        for c in contents:
                            if c.get("type") == "audio" and c.get("transcript"):
                                _save_message(
                                    conversation_id, "ai", c["transcript"]
                                )
                            elif c.get("type") == "text" and c.get("text"):
                                _save_message(
                                    conversation_id, "ai", c["text"]
                                )

            # ---- Function call → execute tool + send result ----
            elif event_type == _FUNCTION_CALL_DONE_EVENT:
                call_id = event.get("call_id", "")
                fn_name = event.get("name", "")
                fn_args = event.get("arguments", "{}")

                log.info(f"[REALTIME] Tool call: {fn_name} — call_id={call_id}")

                result = await _execute_tool_call(fn_name, fn_args)

                # Send the function output back to OpenAI
                await openai_ws.send(json.dumps({
                    "type": "conversation.item.create",
                    "item": {
                        "type": "function_call_output",
                        "call_id": call_id,
                        "output": result,
                    },
                }))

                # Ask the model to continue after receiving tool output
                await openai_ws.send(json.dumps({
                    "type": "response.create",
                }))

            # ---- Forward everything to the browser ----
            try:
                await client_ws.send_text(raw_message)
            except Exception:
                break

    except websockets.exceptions.ConnectionClosed:
        log.info(
            f"[REALTIME] OpenAI→Client relay ended — conversation={conversation_id}"
        )
    except Exception as e:
        log.error(f"[REALTIME] OpenAI→Client relay error: {e}")
