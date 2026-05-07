# ai/src/generic_agents/services/chat_service_v2.py
import asyncio
import base64
import json
import os
import re
import time
from typing import List, Optional
from fastapi import UploadFile
from sqlalchemy.orm import Session
from langchain_core.messages import SystemMessage, BaseMessage, HumanMessage


from ..db.models import AgentActionLog, Conversation
from ..prompt import BasePrompts
from ..services import file_service
from ..services.agent import create_generic_agent, get_chat_history
from ..services.summarizer import LIVE_BUFFER_SIZE
from ..tools.tool_context import current_conversation_id, current_user_id
from ..utils.logger import log
from ai.src.platform_core.db.models import LlmUsage
from ai.src.utils.cost import calculate_cost
from datetime import datetime as _dt


def _persist_audit_log(
    conversation_id: Optional[str],
    user_id: Optional[str],
    client_id: Optional[str],
    tool_name: str,
    tool_args: Optional[dict],
    output_str: str,
    duration_ms: Optional[int],
    error: Optional[str],
) -> None:
    """Best-effort write to agent_action_logs. Never raises."""
    if not user_id or not tool_name:
        return
    try:
        from ai.src.data.db import SessionLocal

        # Sanitize args (drop heavy fields like base64 / huge prompts)
        safe_args = None
        if isinstance(tool_args, dict):
            safe_args = {}
            for k, v in tool_args.items():
                if isinstance(v, str) and len(v) > 4000:
                    safe_args[k] = v[:4000] + "…[truncated]"
                else:
                    safe_args[k] = v

        # Truncate output preview
        preview = (output_str or "")[:1000]

        db_audit = SessionLocal()
        try:
            log_row = AgentActionLog(
                conversation_id=conversation_id,
                user_id=user_id,
                client_id=client_id,
                tool_name=tool_name,
                tool_args=safe_args,
                result_summary=preview,
                status="error" if error else "success",
                error_message=error[:2000] if error else None,
                duration_ms=duration_ms,
            )
            db_audit.add(log_row)
            db_audit.commit()
        finally:
            db_audit.close()
    except Exception as e:
        log.warning(f"[AUDIT] Failed to persist tool log: {e}")


def _record_llm_usage(
    db: Session,
    user_id: Optional[str],
    model: Optional[str],
    input_tokens: int,
    output_tokens: int,
    usage_type: str = "chat",
) -> None:
    """Best-effort persistence of an LlmUsage row. Quota indicator reads
    these rows aggregated by user_id over the current month — without
    them, the quota stays at 0% forever."""
    if not user_id or not model:
        log.info(f"[USAGE] skip record: user_id={user_id} model={model}")
        return
    if input_tokens <= 0 and output_tokens <= 0:
        log.info(f"[USAGE] skip record (no tokens reported): user={user_id} model={model}")
        return
    try:
        cost = calculate_cost(model, input_tokens, output_tokens)
        db.add(LlmUsage(
            user_id=user_id,
            model=model,
            usage_type=usage_type,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            cost_usd=cost,
            timestamp=_dt.utcnow(),
        ))
        db.commit()
        log.info(f"[USAGE] recorded user={user_id} model={model} in={input_tokens} out={output_tokens} cost=${cost:.6f}")
    except Exception as e:
        log.warning(f"[CHAT_SERVICE] Failed to record LLM usage: {e}")
        try:
            db.rollback()
        except Exception:
            pass


def _extract_usage(message_or_chunk) -> tuple[int, int]:
    """Pull (input_tokens, output_tokens) from a LangChain AIMessage or
    streamed chunk. Supports both `usage_metadata` (LangChain canonical)
    and `response_metadata.token_usage` (OpenAI-style)."""
    if message_or_chunk is None:
        return 0, 0
    meta = getattr(message_or_chunk, "usage_metadata", None)
    if isinstance(meta, dict):
        return int(meta.get("input_tokens") or 0), int(meta.get("output_tokens") or 0)
    rmeta = getattr(message_or_chunk, "response_metadata", None) or {}
    tu = rmeta.get("token_usage") if isinstance(rmeta, dict) else None
    if isinstance(tu, dict):
        return int(tu.get("prompt_tokens") or 0), int(tu.get("completion_tokens") or 0)
    return 0, 0


# ── Smart Tool Suggestion Detection ──────────────────────────────

# Patterns that suggest web search would be helpful
_WEB_SEARCH_PATTERNS = [
    # Temporal / current info (FR + EN)
    r"\b(actualit[ée]s?|derni[eè]res?\s+nouvelles|en\s+20\d{2}|aujourd'?hui|récemment|cette\s+semaine|ce\s+mois)\b",
    r"\b(latest|recent|current|today|this\s+week|this\s+month|in\s+20\d{2}|breaking\s+news|trending)\b",
    # Explicit search intent
    r"\b(cherche[rz]?|recherche[rz]?|trouve[rz]?|search|find|look\s+up|google)\b",
    # Real-time data
    r"\b(prix|cours|taux|météo|weather|stock\s+price|exchange\s+rate|score|résultat[s]?)\b",
    r"\b(combien\s+coûte|quel\s+est\s+le\s+prix|how\s+much|what\s+is\s+the\s+price)\b",
    # News / events
    r"\b(news|nouvelles|événement[s]?|event[s]?|annonce[s]?|announcement)\b",
    # Specific factual queries about current state
    r"\b(qui\s+est\s+le\s+président|who\s+is\s+the|quel\s+est\s+le\s+dernier|what\s+is\s+the\s+latest)\b",
    # Comparison with real data
    r"\b(compar[eé]|compare|versus|vs\.?|benchmark)\b.*\b(march[ée]|market|produit|product)\b",
]

# Patterns that suggest code interpreter would be helpful
_CODE_INTERPRETER_PATTERNS = [
    # Math / calculations (FR + EN)
    r"\b(calcul[eé]|calculer|compute|calculate|résou[ds]|solve)\b",
    r"\b(statistique[s]?|statistics|régression|regression|corrélation|correlation|écart[- ]type|standard\s+deviation)\b",
    # Data analysis
    r"\b(analyse[rz]?\s+(les\s+)?données|analyze?\s+data|data\s+analysis|traite[rz]?\s+les\s+données)\b",
    # Charts / visualization
    r"\b(graphique|graph|chart|plot|visualis|histogram|diagramme|courbe)\b",
    # Code execution
    r"\b(exécute[rz]?|execute|run\s+code|lance[rz]?\s+le\s+code|test\s+this\s+code)\b",
    r"\b(script\s+python|code\s+python|programme|algorithm)\b",
    # Numerical / tabular
    r"\b(tableau|table|csv|excel|spreadsheet|matrice|matrix)\b",
    # Mathematical expressions
    r"\b(intégral[e]?|integral|dérivé[e]?|derivative|équation|equation|formule|formula)\b",
    r"\d+[\s]*[\+\-\*\/\^][\s]*\d+",  # Simple math expressions like "25 * 30"
]


def detect_tool_suggestions(
    message: str,
    enable_web_search: bool,
    enable_code_interpreter: bool,
) -> List[dict]:
    """
    Analyze user message to detect if disabled tools would be useful.

    Returns a list of suggestion dicts:
    [{"tool": "web_search", "reason": "..."}, {"tool": "code_interpreter", "reason": "..."}]
    """
    suggestions = []
    msg_lower = message.lower().strip()

    # Skip very short messages or greetings
    if len(msg_lower) < 10:
        return suggestions

    # Check web search
    if not enable_web_search:
        for pattern in _WEB_SEARCH_PATTERNS:
            if re.search(pattern, msg_lower, re.IGNORECASE):
                suggestions.append({
                    "tool": "web_search",
                    "reason": "Votre question semble nécessiter des informations actuelles ou en temps réel.",
                    "reason_en": "Your question seems to require current or real-time information.",
                })
                break

    # Check code interpreter
    if not enable_code_interpreter:
        for pattern in _CODE_INTERPRETER_PATTERNS:
            if re.search(pattern, msg_lower, re.IGNORECASE):
                suggestions.append({
                    "tool": "code_interpreter",
                    "reason": "Votre demande pourrait bénéficier d'un calcul ou d'une analyse de données.",
                    "reason_en": "Your request could benefit from computation or data analysis.",
                })
                break

    if suggestions:
        log.info(f"[TOOL_SUGGEST] Detected suggestions: {[s['tool'] for s in suggestions]} for message: {msg_lower[:80]}...")

    return suggestions


IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}


def is_image_file(filename: str) -> bool:
    """Check if a file is an image based on its extension."""
    ext = os.path.splitext(filename)[1].lower()
    return ext in IMAGE_EXTENSIONS


def build_agent_context(
    conversation_id: str,
    db: Session
) -> List[BaseMessage]:
    """
    Build agent context using sliding window approach.
    
    Returns: [Summary as SystemMessage] + [Last N raw messages]
    
    This prevents context overflow by:
    1. Using compressed summary for older messages
    2. Keeping only recent messages as raw history
    """
    conversation = db.get(Conversation, conversation_id)
    if not conversation:
        log.info(f"[CHAT_SERVICE] Conversation not found: {conversation_id}")
        return []
    
    chat_history = get_chat_history(conversation_id)
    all_messages = chat_history.messages
    
    context: List[BaseMessage] = []
    
    # 1. Add existing summary if present (compressed historical context)
    if conversation.summary:
        summary_msg = SystemMessage(
            content=f"[CONVERSATION SUMMARY - Previous context]\n{conversation.summary}"
        )
        context.append(summary_msg)
        log.info(f"[CHAT_SERVICE] Added summary to context ({len(conversation.summary)} chars)")
    
    # 2. Add only last N messages as live buffer (raw recent history)
    # Strip any SystemMessage from the live buffer — providers like Nebius
    # require system messages strictly at index 0, otherwise the request
    # is rejected with "System message must be at the beginning."
    live_raw = all_messages[-LIVE_BUFFER_SIZE:]
    live_messages = [m for m in live_raw if getattr(m, "type", None) != "system"]
    context.extend(live_messages)

    log.info(
        f"[CHAT_SERVICE] Built context: summary={bool(conversation.summary)}, "
        f"live_messages={len(live_messages)} (filtered {len(live_raw) - len(live_messages)} system msgs), "
        f"total_in_db={len(all_messages)}"
    )

    return context


def _extract_text_from_file(file_content: bytes, filename: str) -> str:
    """Extract text from common file types for non-OpenAI models."""
    ext = os.path.splitext(filename)[1].lower()
    text = ""
    try:
        if ext == ".txt" or ext == ".md" or ext == ".csv" or ext == ".json":
            text = file_content.decode("utf-8", errors="replace")
        elif ext == ".pdf":
            import pypdf
            import io
            reader = pypdf.PdfReader(io.BytesIO(file_content))
            text = "\n".join(page.extract_text() or "" for page in reader.pages)
        elif ext == ".docx":
            from docx import Document
            import io
            doc = Document(io.BytesIO(file_content))
            text = "\n".join(p.text for p in doc.paragraphs)
        elif ext == ".xlsx" or ext == ".xls":
            import openpyxl
            import io
            wb = openpyxl.load_workbook(io.BytesIO(file_content), data_only=True)
            parts = []
            for ws in wb.worksheets:
                parts.append(f"## Sheet: {ws.title}")
                for row in ws.iter_rows(values_only=True):
                    parts.append(" | ".join(str(c) if c is not None else "" for c in row))
            text = "\n".join(parts)
        else:
            # Try as plain text
            text = file_content.decode("utf-8", errors="replace")
    except Exception as e:
        log.warning(f"[CHAT_SERVICE] Text extraction failed for {filename}: {e}")
        text = f"[Could not extract text from {filename}]"

    # Limit to ~12k chars to not blow context
    if len(text) > 12000:
        text = text[:12000] + f"\n\n... [truncated — file has {len(text)} characters total]"
    return text


async def handle_file_upload_to_conversation(
    file: UploadFile,
    conversation_id: str,
    db: Session,
    using_non_openai: bool = False,
) -> dict:
    """
    Handle file upload and add to conversation vector store.

    Args:
        file: Uploaded file from request
        conversation_id: ID of the conversation
        db: Database session
        using_non_openai: If True, extract text inline instead of using OpenAI vector store

    Returns:
        File metadata dict for attaching to user message
    """
    log.info(f"[CHAT_SERVICE] Processing file upload: {file.filename} (non_openai={using_non_openai})")

    # Read file content
    await file.seek(0)
    file_content = await file.read()

    # ── Image → base64 for vision (skip vector store) ──────────────
    if is_image_file(file.filename):
        ext = os.path.splitext(file.filename)[1].lower()
        mime = f"image/{ext.lstrip('.')}"
        log.info(f"[CHAT_SERVICE] Image detected ({file.filename}), encoding as base64 for vision")
        b64 = base64.b64encode(file_content).decode("utf-8")
        return {
            "filename": file.filename,
            "size": len(file_content),
            "content_type": mime,
            "is_image": True,
            "image_base64": b64,
        }

    # ── Non-OpenAI models: extract text and inject into context ────
    if using_non_openai:
        extracted_text = _extract_text_from_file(file_content, file.filename)
        log.info(f"[CHAT_SERVICE] Extracted {len(extracted_text)} chars from {file.filename} for non-OpenAI model")

        chat_history = get_chat_history(conversation_id)
        # Use HumanMessage (not SystemMessage) so it survives the "system at
        # index 0 only" filter applied to the live buffer for Nebius/Qwen.
        # `hidden=True` lets the conversations API skip it when streaming
        # history back to the SPA — the user shouldn't see the raw extracted
        # text in their chat (ChatGPT/Claude UX), only the agent does.
        file_context_msg = HumanMessage(
            content=(
                f"[Attached file: {file.filename}]\n\n"
                f"```\n{extracted_text}\n```\n\n"
                f"(Use this file content to answer my next question.)"
            ),
            additional_kwargs={"hidden": True, "file_context": True, "filename": file.filename},
        )
        chat_history.add_message(file_context_msg)

        return {
            "filename": file.filename,
            "size": len(file_content),
            "content_type": file.content_type,
            "extracted_text": True,
        }

    # ── OpenAI models: upload to vector store ──────────────────────
    # Upload to OpenAI
    openai_file_id = file_service.upload_file_bytes_to_openai(
        file_bytes=file_content,
        filename=file.filename
    )

    # Add to conversation vector store
    file_service.add_file_to_conversation_vector_store(
        conversation_id=conversation_id,
        openai_file_id=openai_file_id,
        db=db
    )

    chat_history = get_chat_history(conversation_id)
    # HumanMessage with hidden flag — see comment above for non-OpenAI branch.
    chat_history.add_message(HumanMessage(
        content=(
            f"[Attached file: {file.filename}] — uploaded to this conversation's "
            f"vector store. Use the file_search tool to answer questions about it."
        ),
        additional_kwargs={"hidden": True, "file_context": True, "filename": file.filename},
    ))

    log.info(f"[CHAT_SERVICE] File uploaded and added to conversation vector store")

    # Return file metadata for attaching to user message
    return {
        "filename": file.filename,
        "size": len(file_content),
        "content_type": file.content_type,
        "openai_file_id": openai_file_id,
    }


def handle_workspace_toggle_sync(
    conversation: Conversation,
    enable_workspace_files: bool,
    db: Session
) -> None:
    """
    Handle workspace files toggle state change and sync if needed.
    
    Args:
        conversation: Conversation object
        enable_workspace_files: New toggle state
        db: Database session
    """
    # Check if toggle just turned ON
    if enable_workspace_files and not conversation.enable_workspace_files:
        log.info(f"[CHAT_SERVICE] Toggle enabled - syncing conversation files to workspace")
        file_service.sync_conversation_files_to_workspace(
            conversation_id=conversation.id,
            db=db
        )
    
    # Update toggle state
    conversation.enable_workspace_files = enable_workspace_files
    db.commit()


async def create_agent_instance(
    agent,
    model: str,
    conversation_id: str,
    enable_web_search: bool,
    enable_code_interpreter: bool,
    db: Session,
    streaming: bool = True,
    sender_info: dict = None,
):
    """
    Create LangChain agent instance with configured tools.
    """
    # Get correct vector store for agent
    vector_store_id = file_service.get_agent_vector_store(conversation_id, db)
    enable_file_search = vector_store_id is not None
    
    # Get conversation to check settings
    conversation = db.get(Conversation, conversation_id)
    enable_github_mcp = conversation.enable_github_mcp if conversation else False
    enable_outlook_mcp = conversation.enable_outlook_mcp if conversation else False
    enable_teams_mcp = conversation.enable_teams_mcp if conversation else False
    enable_sharepoint_mcp = conversation.enable_sharepoint_mcp if conversation else False
    github_repo_url = conversation.github_repo_url if conversation else None

    # Auto-enable Microsoft 365 MCP servers when the user has connected their
    # account via /profile (microsoft_access_token persisted on UserProfile).
    # The OAuth itself is the consent — no need for a separate per-conversation
    # toggle. Matches ChatGPT/Claude UX: connect once, it works everywhere.
    if conversation and conversation.user_id:
        try:
            from ai.src.platform_core.db.models import UserProfileModel
            from ..tools.microsoft_graph_tools import set_graph_user_context
            profile = db.query(UserProfileModel).filter(
                UserProfileModel.user_id == conversation.user_id
            ).first()
            if profile and profile.microsoft_access_token:
                enable_outlook_mcp = True
                enable_teams_mcp = True
                enable_sharepoint_mcp = True
                # Bind the user_id into a contextvar so the Graph tools
                # know whose delegated token to use when invoked.
                set_graph_user_context(conversation.user_id)
                log.info(f"[CHAT_SERVICE] Auto-enabled M365 tools (user {conversation.user_id} has connected 365)")
            else:
                set_graph_user_context(None)
        except Exception as e:
            log.warning(f"[CHAT_SERVICE] Could not check M365 connection: {e}")
    
    log.info(f"[CHAT_SERVICE] Creating agent with tools - Web:{enable_web_search}, Code:{enable_code_interpreter}, Files:{enable_file_search}, GitHub_MCP:{enable_github_mcp}, Outlook_MCP:{enable_outlook_mcp}, Teams_MCP:{enable_teams_mcp}, SharePoint_MCP:{enable_sharepoint_mcp}, Streaming:{streaming}")

    agent_instance = await create_generic_agent(
        model=model,
        temperature=float(agent.temperature),
        base_prompt=agent.base_prompt,
        enable_web_search=enable_web_search,
        enable_code_interpreter=enable_code_interpreter,
        enable_file_search=enable_file_search,
        vector_store_id=vector_store_id,
        enable_github_mcp=enable_github_mcp,
        enable_outlook_mcp=enable_outlook_mcp,
        enable_teams_mcp=enable_teams_mcp,
        enable_sharepoint_mcp=enable_sharepoint_mcp,
        github_repo_url=github_repo_url,
        conversation_id=conversation_id,
        streaming=streaming,
        sender_info=sender_info,
    )
    
    return agent_instance


def run_agent_with_history(
    agent_instance,
    conversation_id: str,
    message: str,
    db: Session,
    file_metadata: Optional[dict] = None,
    user_id: Optional[str] = None,
    model: Optional[str] = None,
) -> str:
    """
    Run agent with sliding window context and save response.
    
    Uses [Summary] + [Last N Messages] instead of full history
    to prevent context overflow.
    """
    # Get chat history
    chat_history = get_chat_history(conversation_id)
    
    # Default prompt for image-only uploads
    image_prompt = message if message.strip() else BasePrompts.only_img_input()
    
    # Add user message to DB history
    if file_metadata and file_metadata.get("is_image"):
        # Save text-only placeholder (no base64 in DB!)
        placeholder = f'{message}' if message.strip() else f'[Attached image: {file_metadata["filename"]}]'
        chat_history.add_message(HumanMessage(
            content=placeholder,
            additional_kwargs={"file": {
                "filename": file_metadata["filename"],
                "content_type": file_metadata["content_type"],
                "is_image": True,
            }}
        ))
    elif file_metadata:
        human_msg = HumanMessage(
            content=message,
            additional_kwargs={"file": file_metadata}
        )
        chat_history.add_message(human_msg)
    else:
        chat_history.add_user_message(message)
    
    # Build sliding window context: [Summary] + [Last N Messages]
    context = build_agent_context(conversation_id, db)
    
    # Inject multimodal image into live context (replaces text placeholder)
    if file_metadata and file_metadata.get("is_image"):
        mime = file_metadata["content_type"]
        b64 = file_metadata["image_base64"]
        context[-1] = HumanMessage(
            content=[
                {"type": "text", "text": image_prompt},
                {
                    "type": "image_url",
                    "image_url": {"url": f"data:{mime};base64,{b64}"},
                },
            ]
        )
    
    # Run agent with windowed context (not full history)
    log.info(f"[CHAT_SERVICE] Running agent with message: {(message or '[image-only]')[:50]}...")
    result = agent_instance.invoke({"messages": context})

    # Extract AI response
    ai_reply = result["messages"][-1].content if result.get("messages") else "No response"

    # Save AI response to history
    chat_history.add_ai_message(ai_reply)

    # Sum token usage across every AI message produced this turn (the
    # ReAct agent may invoke the model several times for tool calls).
    total_in = 0
    total_out = 0
    for m in (result.get("messages") or []):
        in_t, out_t = _extract_usage(m)
        total_in += in_t
        total_out += out_t
    _record_llm_usage(db, user_id, model, total_in, total_out, "chat")

    return ai_reply


# ── NDJSON helpers for live activity tracking ──────────────────────

# Tool name → human-readable label mapping
_TOOL_LABELS = {
    "tavily_search_results_json": "Recherche web...",
    "web_search": "Recherche web...",
    "tavily_search": "Recherche web...",
    "file_search": "Recherche dans les fichiers...",
    "code_interpreter": "Exécution de code...",
    "send_email": "Envoi d'email...",
    "email_tool": "Envoi d'email...",
    "teams_tool": "Envoi via Teams...",
    "slack_tool": "Envoi via Slack...",
    "github_tools": "Appel GitHub...",
    "generate_document": "Génération du document...",
    "generate_image": "Génération de l'image...",
}

# Internal LangChain chain names to ignore
_INTERNAL_CHAINS = {
    "RunnableSequence", "RunnableLambda", "ChatPromptTemplate",
    "RunnableParallel", "ChannelWrite", "ChannelRead",
    "RunnablePassthrough", "RunnableAssign",
}


def _step_id(prefix: str) -> str:
    return f"{prefix}-{int(time.time() * 1000)}"


def _truncate_detail(value: str, limit: int = 120) -> str:
    clean = " ".join((value or "").split())
    if len(clean) <= limit:
        return clean
    return clean[: limit - 1].rstrip() + "…"


def _emit(data: dict) -> str:
    """Serialize a dict to a NDJSON line."""
    return json.dumps(data, ensure_ascii=False) + "\n"


def _tool_label(name: str, phase: str = "start") -> str:
    """Get human-readable label for a tool."""
    if phase == "start":
        return _TOOL_LABELS.get(name, f"Exécution : {name}...")
    # end phase — tool completed
    base = _TOOL_LABELS.get(name, name)
    return base.rstrip(".").rstrip(" ") if base else name


def _activity_strategy_detail(
    enable_web_search: bool,
    enable_code_interpreter: bool,
    enable_workspace_files: bool,
    file_metadata: Optional[dict],
) -> str:
    enabled = []
    if enable_web_search:
        enabled.append("recherche web")
    if enable_code_interpreter:
        enabled.append("calcul/code")
    if enable_workspace_files or file_metadata:
        enabled.append("fichiers")
    if not enabled:
        return "Réponse directe avec vérification interne de cohérence."
    return "Outils disponibles : " + ", ".join(enabled) + "."


async def stream_tool_suggestions(
    suggestions: List[dict],
):
    """
    Async generator that emits tool suggestion events as NDJSON.

    The frontend will display suggestion cards with Accept/Refuse buttons.
    No agent is run — we wait for the user's decision.

    Event type:
      {"type": "suggestion", "tool": "web_search", "reason": "..."}
    """
    for suggestion in suggestions:
        yield _emit({
            "type": "suggestion",
            "tool": suggestion["tool"],
            "reason": suggestion.get("reason", ""),
            "reason_en": suggestion.get("reason_en", ""),
        })
    yield _emit({"type": "done"})


async def stream_agent_response(
    agent_instance,
    conversation_id: str,
    message: str,
    db: Session,
    file_metadata: Optional[dict] = None,
    user_id: Optional[str] = None,
    model: Optional[str] = None,
    enable_web_search: bool = False,
    enable_code_interpreter: bool = False,
    enable_workspace_files: bool = False,
):
    """
    Async generator that streams agent response as NDJSON events.

    Event types:
      {"type": "token", "content": "..."}           — LLM text token
      {"type": "step", "event": "start|end", ...}   — tool/activity step
      {"type": "done"}                               — stream complete
      {"type": "error", "message": "..."}            — error occurred

    Uses sliding window context: [Summary] + [Last N Messages]
    Saves user message before streaming, AI response after.
    """
    # Get chat history
    chat_history = get_chat_history(conversation_id)

    # Default prompt for image-only uploads
    image_prompt = message if message.strip() else "Analyze this image."

    # Add user message to DB history BEFORE streaming
    if file_metadata and file_metadata.get("is_image"):
        placeholder = f'{message}' if message.strip() else f'[Attached image: {file_metadata["filename"]}]'
        chat_history.add_message(HumanMessage(
            content=placeholder,
            additional_kwargs={"file": {
                "filename": file_metadata["filename"],
                "content_type": file_metadata["content_type"],
                "is_image": True,
            }}
        ))
    elif file_metadata:
        human_msg = HumanMessage(
            content=message,
            additional_kwargs={"file": file_metadata}
        )
        chat_history.add_message(human_msg)
    else:
        chat_history.add_user_message(message)

    # Build sliding window context: [Summary] + [Last N Messages]
    context = build_agent_context(conversation_id, db)

    # Inject multimodal image into live context (replaces text placeholder)
    if file_metadata and file_metadata.get("is_image"):
        mime = file_metadata["content_type"]
        b64 = file_metadata["image_base64"]
        context[-1] = HumanMessage(
            content=[
                {"type": "text", "text": image_prompt},
                {
                    "type": "image_url",
                    "image_url": {"url": f"data:{mime};base64,{b64}"},
                },
            ]
        )

    log.info(f"[CHAT_SERVICE] Streaming agent response (NDJSON) for message: {(message or '[image-only]')[:50]}...")

    # Make conversation_id + user_id visible to tools (contextvars) so that
    # generated artifacts (DOCX/PDF/XLSX/CSV/images) can be persisted in
    # ConversationAsset and listed back in the per-conversation files panel.
    _ctx_conv_token = current_conversation_id.set(conversation_id)
    _ctx_user_token = current_user_id.set(user_id)

    # Resolve client_id for audit logging (cached for the whole turn)
    _audit_client_id: Optional[str] = None
    try:
        _conv_obj = db.get(Conversation, conversation_id)
        if _conv_obj:
            _audit_client_id = _conv_obj.client_id
    except Exception:
        pass

    # Accumulate full response for DB save
    full_response = ""
    # Track tool start times for duration calculation
    step_start_times: dict[str, float] = {}
    # Capture tool inputs at start so we can persist them on end
    step_inputs: dict[str, dict] = {}
    # Accumulate LLM token usage across every model call this turn
    total_input_tokens = 0
    total_output_tokens = 0
    model_reasoning_step_id: Optional[str] = None
    synthesis_step_id: Optional[str] = None
    first_token_sent = False

    try:
        analysis_id = _step_id("analysis")
        yield _emit({
            "type": "step",
            "event": "start",
            "id": analysis_id,
            "name": "request_analysis",
            "label": "Analyse de la demande",
            "detail": _truncate_detail(message or image_prompt),
        })
        yield _emit({
            "type": "step",
            "event": "end",
            "id": analysis_id,
            "name": "request_analysis",
            "label": "Demande comprise",
            "duration_ms": 120,
        })

        strategy_id = _step_id("strategy")
        yield _emit({
            "type": "step",
            "event": "start",
            "id": strategy_id,
            "name": "response_strategy",
            "label": "Préparation de la stratégie",
            "detail": _activity_strategy_detail(
                enable_web_search=enable_web_search,
                enable_code_interpreter=enable_code_interpreter,
                enable_workspace_files=enable_workspace_files,
                file_metadata=file_metadata,
            ),
        })
        yield _emit({
            "type": "step",
            "event": "end",
            "id": strategy_id,
            "name": "response_strategy",
            "label": "Stratégie prête",
            "duration_ms": 180,
        })

        model_reasoning_step_id = _step_id("model")
        yield _emit({
            "type": "step",
            "event": "start",
            "id": model_reasoning_step_id,
            "name": "model_reasoning",
            "label": "Le modèle raisonne",
            "detail": "Résumé opérationnel visible, sans exposer le raisonnement interne brut.",
        })

        # Stream tokens using astream_events with windowed context
        # Use heartbeat to prevent Cloudflare / proxy idle-timeout (≈100s)
        # while NOT cancelling the underlying __anext__() — long-running
        # tools (image gen, slow APIs) need the iterator to stay alive
        # past the heartbeat window. asyncio.wait_for would cancel it.
        HEARTBEAT_INTERVAL = 15  # seconds
        event_aiter = agent_instance.astream_events(
            {"messages": context},
            version="v2"
        ).__aiter__()

        next_task: Optional[asyncio.Task] = None

        while True:
            if next_task is None:
                next_task = asyncio.create_task(event_aiter.__anext__())

            done, _pending = await asyncio.wait(
                {next_task},
                timeout=HEARTBEAT_INTERVAL,
            )

            if next_task not in done:
                # Heartbeat fired — task still running, just nudge the proxy
                yield _emit({"type": "keepalive"})
                continue

            try:
                event = next_task.result()
            except StopAsyncIteration:
                next_task = None
                break
            except Exception as exc:
                next_task = None
                raise exc
            finally:
                if next_task is not None and next_task.done():
                    next_task = None

            kind = event["event"]

            if kind == "on_chat_model_stream":
                chunk = event["data"].get("chunk")
                if chunk and hasattr(chunk, "content") and chunk.content:
                    content = chunk.content
                    if isinstance(content, list):
                        text_content = "".join(
                            block.get("text", "") if isinstance(block, dict) else str(block)
                            for block in content
                        )
                    else:
                        text_content = content

                    if text_content:
                        if not first_token_sent:
                            first_token_sent = True
                            if model_reasoning_step_id:
                                yield _emit({
                                    "type": "step",
                                    "event": "end",
                                    "id": model_reasoning_step_id,
                                    "name": "model_reasoning",
                                    "label": "Raisonnement prêt",
                                    "duration_ms": 600,
                                })
                                model_reasoning_step_id = None
                            if synthesis_step_id:
                                yield _emit({
                                    "type": "step",
                                    "event": "end",
                                    "id": synthesis_step_id,
                                    "name": "final_synthesis",
                                    "label": "Synthèse prête",
                                    "duration_ms": 350,
                                })
                                synthesis_step_id = None
                        full_response += text_content
                        yield _emit({"type": "token", "content": text_content})

            elif kind == "on_chat_model_end":
                output_msg = event.get("data", {}).get("output")
                in_t, out_t = _extract_usage(output_msg)
                total_input_tokens += in_t
                total_output_tokens += out_t
                log.info(f"[USAGE] on_chat_model_end in={in_t} out={out_t} (cumulative in={total_input_tokens} out={total_output_tokens})")

            elif kind == "on_tool_start":
                run_id = str(event.get("run_id", ""))
                tool_name = event.get("name", "unknown")
                if model_reasoning_step_id:
                    yield _emit({
                        "type": "step",
                        "event": "end",
                        "id": model_reasoning_step_id,
                        "name": "model_reasoning",
                        "label": "Outil sélectionné",
                        "duration_ms": 420,
                    })
                    model_reasoning_step_id = None
                step_start_times[run_id] = time.time()
                # Extract tool input for enriched display
                tool_input = event.get("data", {}).get("input", {})
                # Stash for audit-log persistence on tool_end
                if isinstance(tool_input, dict):
                    step_inputs[run_id] = tool_input
                detail = ""
                if tool_name in ("tavily_search_results_json", "web_search", "tavily_search"):
                    query = tool_input.get("query", "") if isinstance(tool_input, dict) else str(tool_input)
                    detail = f'"{query}"' if query else ""
                elif tool_name == "send_email":
                    to = tool_input.get("to", "") if isinstance(tool_input, dict) else ""
                    subj = tool_input.get("subject", "") if isinstance(tool_input, dict) else ""
                    detail = f"{to} — {subj}" if to else ""
                elif tool_name == "generate_document":
                    title = tool_input.get("title", "") if isinstance(tool_input, dict) else ""
                    fmt = tool_input.get("format", "docx") if isinstance(tool_input, dict) else "docx"
                    detail = f"{title} ({fmt.upper()})" if title else ""
                elif tool_name == "generate_image":
                    img_prompt = tool_input.get("prompt", "")[:80] if isinstance(tool_input, dict) else ""
                    detail = f'"{img_prompt}"' if img_prompt else ""
                elif tool_name in ("teams_tool", "slack_tool"):
                    msg = tool_input.get("message", "")[:60] if isinstance(tool_input, dict) else ""
                    detail = msg if msg else ""
                yield _emit({
                    "type": "step",
                    "event": "start",
                    "id": run_id,
                    "name": tool_name,
                    "label": _tool_label(tool_name, "start"),
                    "detail": detail,
                })

            elif kind == "on_tool_end":
                run_id = str(event.get("run_id", ""))
                tool_name = event.get("name", "unknown")
                started = step_start_times.pop(run_id, None)
                duration_ms = int((time.time() - started) * 1000) if started else None
                # Extract rich output data
                tool_output = event.get("data", {}).get("output", "")
                output_str = str(tool_output) if tool_output else ""
                # ToolMessage from langchain: pull .content if present
                content_attr = getattr(tool_output, "content", None)
                if content_attr and isinstance(content_attr, str):
                    output_str = content_attr

                # ── Audit trail (best-effort; never break the stream) ──
                tool_args_for_audit = step_inputs.pop(run_id, None)
                _persist_audit_log(
                    conversation_id=conversation_id,
                    user_id=user_id,
                    client_id=_audit_client_id,
                    tool_name=tool_name,
                    tool_args=tool_args_for_audit,
                    output_str=output_str,
                    duration_ms=duration_ms,
                    error=None,
                )

                # ── Conditional recipes (vague C) — fire-and-forget ──
                try:
                    from .recipe_service import evaluate_recipes_for_tool
                    evaluate_recipes_for_tool(user_id, tool_name, output_str)
                except Exception as e:
                    log.warning(f"[RECIPES] dispatch failed: {e}")
                sources = []
                if tool_name in ("tavily_search_results_json", "web_search", "tavily_search"):
                    # Extract URLs from web search results
                    import re as _re
                    url_matches = _re.findall(r'https?://[^\s\)]+', output_str)
                    # Extract titles: "[1] Title (Site)"
                    title_matches = _re.findall(r'\[\d+\]\s+(.+?)(?:\n|$)', output_str)
                    for i, url in enumerate(url_matches[:6]):
                        title = title_matches[i] if i < len(title_matches) else url
                        sources.append({"url": url.rstrip(".,"), "title": title.strip()})
                yield _emit({
                    "type": "step",
                    "event": "end",
                    "id": run_id,
                    "name": tool_name,
                    "label": _tool_label(tool_name, "end"),
                    "duration_ms": duration_ms,
                    "sources": sources if sources else None,
                })

                # ── Force-stream image markdown ────────────────────────
                # Some Nebius/Qwen models drop the tool output and reply
                # empty after generate_image, so the user sees nothing.
                # We push the markdown returned by the tool straight into
                # the stream as token events and into full_response so it
                # also lands in conversation history.
                if (
                    tool_name == "generate_image"
                    and output_str.lstrip().startswith("![")
                ):
                    image_chunk = "\n\n" + output_str.strip() + "\n\n"
                    full_response += image_chunk
                    yield _emit({"type": "token", "content": image_chunk})
                elif synthesis_step_id is None:
                    synthesis_step_id = _step_id("synthesis")
                    yield _emit({
                        "type": "step",
                        "event": "start",
                        "id": synthesis_step_id,
                        "name": "final_synthesis",
                        "label": "Synthèse de la réponse",
                        "detail": "Intégration des résultats avant rédaction.",
                    })

            elif kind == "on_retriever_start":
                run_id = str(event.get("run_id", ""))
                step_start_times[run_id] = time.time()
                yield _emit({
                    "type": "step",
                    "event": "start",
                    "id": run_id,
                    "name": "retriever",
                    "label": "Recherche dans les documents...",
                })

            elif kind == "on_retriever_end":
                run_id = str(event.get("run_id", ""))
                started = step_start_times.pop(run_id, None)
                duration_ms = int((time.time() - started) * 1000) if started else None
                docs = event.get("data", {}).get("output", [])
                doc_count = len(docs) if isinstance(docs, list) else 0
                yield _emit({
                    "type": "step",
                    "event": "end",
                    "id": run_id,
                    "name": "retriever",
                    "label": f"{doc_count} document{'s' if doc_count != 1 else ''} trouvé{'s' if doc_count != 1 else ''}",
                    "duration_ms": duration_ms,
                })

        # Signal stream completion
        if model_reasoning_step_id:
            yield _emit({
                "type": "step",
                "event": "end",
                "id": model_reasoning_step_id,
                "name": "model_reasoning",
                "label": "Raisonnement prêt",
                "duration_ms": 600,
            })
        if synthesis_step_id:
            yield _emit({
                "type": "step",
                "event": "end",
                "id": synthesis_step_id,
                "name": "final_synthesis",
                "label": "Synthèse prête",
                "duration_ms": 350,
            })
        yield _emit({"type": "done"})

    except Exception as e:
        log.error(f"[CHAT_SERVICE] Streaming error: {str(e)}")
        yield _emit({"type": "error", "message": str(e)})
    finally:
        # Restore previous contextvar state so this turn's IDs don't leak
        # into another concurrent request running on the same event loop.
        try:
            current_conversation_id.reset(_ctx_conv_token)
            current_user_id.reset(_ctx_user_token)
        except Exception:
            pass

    # Save AI response to history AFTER streaming completes
    if full_response:
        chat_history.add_ai_message(full_response)
        log.info(f"[CHAT_SERVICE] Stream complete, saved {len(full_response)} chars to history")

        # Trigger summarization check (inline since we're already async)
        from ..services.summarizer import maybe_summarize_conversation
        try:
            maybe_summarize_conversation(conversation_id, db)
        except Exception as e:
            log.info(f"[CHAT_SERVICE] Background summarization failed: {str(e)}")

    # Persist token usage so the per-user monthly quota indicator updates.
    _record_llm_usage(db, user_id, model, total_input_tokens, total_output_tokens, "chat")
