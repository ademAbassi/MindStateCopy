# ai/src/generic_agents/api/routes/chat.py
from datetime import datetime
from urllib.parse import quote

from fastapi import APIRouter, BackgroundTasks, Depends, File, UploadFile, Form, HTTPException, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import func
from sqlalchemy.orm import Session
from typing import List, Optional

from ...db.models import Conversation
from ...services import agent_service, chat_service_v2
from ...services.summarizer import maybe_summarize_conversation
from ...services.llm_factory import is_claude_model, is_grok_model, is_nebius_model
from ...services.team_context import (
    build_team_prompt,
    resolve_team_root_agent_id,
    build_multi_agent_prompt,
)
from ...services.team_runner import should_use_team_runner, stream_team_chat
from ...tools.email_tool import set_sender_context
from ...utils.logger import log

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import Agent, LlmUsage, UserModel, Workspace
from ai.src.platform_core.services import workspace_service
from ai.src.platform_core.services.title_service import generate_conversation_title


def _conversation_headers(conversation: Conversation) -> dict[str, str]:
    headers = {"X-Conversation-Id": conversation.id}
    if conversation.title:
        headers["X-Conversation-Title"] = quote(conversation.title, safe="")
    return headers


def _check_quota(db: Session, user_id: str):
    """Check if user has exceeded their monthly quota. Raises 429 if exceeded."""
    user = db.query(UserModel).filter(UserModel.id == user_id).first()
    if not user:
        return

    costs_limit = user.costs_limit or 5.0
    now = datetime.utcnow()
    start_of_month = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    total_cost = db.query(func.sum(LlmUsage.cost_usd)).filter(
        LlmUsage.user_id == user_id,
        LlmUsage.timestamp >= start_of_month
    ).scalar() or 0.0

    if total_cost >= costs_limit:
        raise HTTPException(
            status_code=429,
            detail="Quota mensuel dépassé. Contactez votre administrateur pour augmenter votre limite."
        )


def _resolve_sender_context(request, user_id: str, db: Session):
    """Resolve the sender email and info: JWT claims -> DB users table."""
    email = None
    info = {}

    # 1. Try JWT claims from Keycloak introspection middleware
    user_data = getattr(request, "state", None)
    if user_data:
        user_dict = getattr(user_data, "user", None)
        if isinstance(user_dict, dict):
            email = user_dict.get("email")
            info["first_name"] = user_dict.get("given_name") or user_dict.get("first_name", "")
            info["last_name"] = user_dict.get("family_name") or user_dict.get("last_name", "")
            
            if email:
                log.info(f"[CHAT_ROUTES] Resolved sender email from JWT: {email}")

    # 2. Query users table for fallback email and other info (role, phone)
    try:
        user = db.query(UserModel).filter(UserModel.id == user_id).first()
        if user:
            if not email and user.email:
                email = user.email
                log.info(f"[CHAT_ROUTES] Resolved sender email from DB: {email}")
            
            info["role"] = getattr(user, "role", None)
            info["phone"] = getattr(user, "phone", None)
            info["job_title"] = getattr(user, "job_title", None) or ""
            if not info.get("first_name"):
                info["first_name"] = getattr(user, "first_name", "")
            if not info.get("last_name"):
                info["last_name"] = getattr(user, "last_name", "")
            if email:
                info["email"] = email
                info["user_id"] = user_id
                
    except Exception as e:
        log.warning(f"[CHAT_ROUTES] Failed to query user info from DB: {e}")

    if not email:
        log.warning(f"[CHAT_ROUTES] Could not resolve sender email for user: {user_id}")

    return email, info


router = APIRouter(prefix="/agents", tags=["Agents Chat"])


@router.post("/{agent_id}/chat")
async def start_chat(
    agent_id: str,
    request: Request,
    user_id: str = Form(...),
    message: str = Form(""),
    model: str = Form(...),
    workspace_id: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    enable_web_search: Optional[bool] = Form(False),
    enable_code_interpreter: Optional[bool] = Form(False),
    enable_workspace_files: Optional[bool] = Form(False),
    enable_github_mcp: Optional[bool] = Form(False),
    github_repo_url: Optional[str] = Form(None),
    enable_outlook_mcp: Optional[bool] = Form(False),
    enable_teams_mcp: Optional[bool] = Form(False),
    enable_sharepoint_mcp: Optional[bool] = Form(False),
    team_id: Optional[int] = Form(None),
    extra_agent_ids: Optional[List[int]] = Form(None),
    streaming: Optional[bool] = Form(True),
    skip_suggestions: Optional[bool] = Form(False),
    background_tasks: BackgroundTasks = None,
    db: Session = Depends(get_db),
):
    """
    Start a new conversation with the agent.
    
    Features:
    - Creates new conversation automatically
    - LangChain agent with configurable tools
    - Supports file upload (to conversation vector store)
    - Toggle workspace files access
    - Streaming response when streaming=True
    """
    try:
        log.info(f"[CHAT] Starting new conversation - Agent: {agent_id}, User: {user_id}, Streaming: {streaming}")

        # 0. Check quota before proceeding
        _check_quota(db, user_id)

        # 1. Ensure workspace exists
        workspace_id = workspace_id if workspace_id else None
        workspace = workspace_service.ensure_workspace(db, workspace_id, user_id, message)
        log.info(f"[CHAT] Using workspace: {workspace.id}")
        workspace_file_search_enabled = bool(enable_workspace_files or workspace.vector_store_id)
        if workspace_file_search_enabled and not enable_workspace_files:
            log.info(f"[CHAT] Auto-enabled workspace file search for workspace {workspace.id}")
        
        # 2a. If a team is tagged, resolve the root agent and build the team prompt
        team_prompt: Optional[str] = None
        if team_id:
            team_prompt, root_agent_id = build_team_prompt(db, team_id)
            if root_agent_id:
                log.info(f"[CHAT] Team #{team_id} tagged → using root agent {root_agent_id}")
                agent_id = str(root_agent_id)
            else:
                log.warning(f"[CHAT] Team #{team_id} has no members — falling back to {agent_id}")

        # 2b. Ensure agent exists
        agent = agent_service.ensure_agent(db, agent_id, workspace.id, user_id)
        bp_preview = (agent.base_prompt or "")[:200].replace("\n", " ⏎ ")
        log.info(
            f"[CHAT] Using agent: id={agent.id} name={agent.name!r} "
            f"base_prompt_len={len(agent.base_prompt or '')} "
            f"base_prompt_preview={bp_preview!r}"
        )

        # 2c. Augment the agent's base_prompt with the team context (in-memory only).
        if team_prompt:
            try:
                agent.base_prompt = (agent.base_prompt or "") + team_prompt
            except Exception:
                pass  # transient mutation; not persisted to DB

        # 2d. Multi-agent ad-hoc tagging: when several @AgentName are mentioned
        # in the same turn (and no team is explicitly tagged), give the LLM a
        # short context block describing the other tagged specialists.
        if not team_id and extra_agent_ids:
            multi_prompt = build_multi_agent_prompt(db, int(agent.id), extra_agent_ids)
            if multi_prompt:
                try:
                    agent.base_prompt = (agent.base_prompt or "") + multi_prompt
                    log.info(
                        f"[CHAT] Multi-agent ad-hoc context added "
                        f"(primary={agent.id}, extras={extra_agent_ids})"
                    )
                except Exception:
                    pass
        
        # 3. Create new conversation
        conversation = Conversation(
            user_id=user_id,
            client_id="mindstate",  # TODO: Get from request context
            workspace_id=workspace.id,
            agent_id=str(agent.id),
            title=generate_conversation_title(message),
            enable_workspace_files=workspace_file_search_enabled,
            enable_github_mcp=enable_github_mcp,
            enable_outlook_mcp=enable_outlook_mcp,
            enable_teams_mcp=enable_teams_mcp,
            enable_sharepoint_mcp=enable_sharepoint_mcp,
            github_repo_url=github_repo_url,
        )
        db.add(conversation)
        db.commit()
        db.refresh(conversation)
        log.info(f"[CHAT] Created conversation: {conversation.id}")

        # 4. Handle file upload (if provided)
        file_metadata = None
        non_openai = is_claude_model(model) or is_grok_model(model) or is_nebius_model(model)
        if file:
            file_metadata = await chat_service_v2.handle_file_upload_to_conversation(
                file=file,
                conversation_id=conversation.id,
                db=db,
                using_non_openai=non_openai,
            )

        # 5. Handle toggle sync (if workspace access enabled and files exist)
        if workspace_file_search_enabled and conversation.openai_file_ids:
            chat_service_v2.handle_workspace_toggle_sync(
                conversation=conversation,
                enable_workspace_files=workspace_file_search_enabled,
                db=db
            )

        # 6. Smart Tool Suggestion — detect if disabled tools would help
        if streaming and not skip_suggestions and message.strip():
            suggestions = chat_service_v2.detect_tool_suggestions(
                message=message,
                enable_web_search=enable_web_search,
                enable_code_interpreter=enable_code_interpreter,
            )
            if suggestions:
                log.info(f"[CHAT] Tool suggestions detected: {[s['tool'] for s in suggestions]}")
                return StreamingResponse(
                    chat_service_v2.stream_tool_suggestions(suggestions),
                    media_type="application/x-ndjson",
                    headers=_conversation_headers(conversation),
                )

        # 7. Resolve sender context (name, email, job_title)
        sender_email, sender_info = _resolve_sender_context(request, user_id, db)
        set_sender_context(sender_email, sender_info)

        # 7b. Multi-agent team orchestration: when a team with >1 distinct
        # member is tagged and we have a streaming, no-file turn, route the
        # request to the team_runner so each member is actually executed
        # in sequence and the trace is streamed to the UI.
        if team_id and streaming and not file and should_use_team_runner(db, team_id):
            log.info(f"[CHAT] Routing to team_runner for team #{team_id}")
            return StreamingResponse(
                stream_team_chat(
                    team_id=team_id,
                    conversation_id=conversation.id,
                    user_id=user_id,
                    user_message=message,
                    model=model,
                    db=db,
                    sender_info=sender_info,
                ),
                media_type="application/x-ndjson",
                headers=_conversation_headers(conversation),
            )

        # 8. Create LangChain agent (with user context in system prompt)
        agent_instance = await chat_service_v2.create_agent_instance(
            agent=agent,
            model=model,
            conversation_id=conversation.id,
            enable_web_search=enable_web_search,
            enable_code_interpreter=enable_code_interpreter,
            db=db,
            streaming=streaming,
            sender_info=sender_info,
        )

        # 9. Run agent - streaming or regular
        if streaming:
            log.info(f"[CHAT] Returning streaming response")
            return StreamingResponse(
                chat_service_v2.stream_agent_response(
                    agent_instance=agent_instance,
                    conversation_id=conversation.id,
                    message=message,
                    db=db,
                    file_metadata=file_metadata,
                    user_id=user_id,
                    model=model,
                ),
                media_type="application/x-ndjson",
                headers=_conversation_headers(conversation),
            )
        else:
            ai_reply = chat_service_v2.run_agent_with_history(
                agent_instance=agent_instance,
                conversation_id=conversation.id,
                message=message,
                db=db,
                file_metadata=file_metadata,
                user_id=user_id,
                model=model,
            )

            log.info(f"[CHAT] Conversation completed successfully")

            # Trigger background summarization for non-streaming
            if background_tasks:
                background_tasks.add_task(maybe_summarize_conversation, conversation.id, db)

            return {
                "conversation_id": conversation.id,
                "reply": ai_reply,
                "agent_id": agent.id,
                "workspace_id": workspace.id,
                "title": conversation.title,
                "enable_workspace_files": workspace_file_search_enabled,
            }

    except Exception as e:
        log.info(f"[CHAT] Failed to start conversation: {str(e)}")
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Chat failed: {str(e)}")


@router.post("/{agent_id}/chat/{conversation_id}")
async def continue_chat(
    conversation_id: str,
    request: Request,
    agent_id: str = "0",
    user_id: str = Form(...),
    message: str = Form(""),
    model: str = Form(...),
    file: Optional[UploadFile] = File(None),
    enable_web_search: Optional[bool] = Form(False),
    enable_code_interpreter: Optional[bool] = Form(False),
    enable_workspace_files: Optional[bool] = Form(False),
    enable_github_mcp: Optional[bool] = Form(False),
    github_repo_url: Optional[str] = Form(None),
    enable_outlook_mcp: Optional[bool] = Form(False),
    enable_teams_mcp: Optional[bool] = Form(False),
    enable_sharepoint_mcp: Optional[bool] = Form(False),
    team_id: Optional[int] = Form(None),
    extra_agent_ids: Optional[List[int]] = Form(None),
    streaming: Optional[bool] = Form(True),
    skip_suggestions: Optional[bool] = Form(False),
    background_tasks: BackgroundTasks = None,
    db: Session = Depends(get_db),
):
    """
    Continue an existing conversation.
    
    Features:
    - Maintains conversation history via SQLChatMessageHistory
    - Supports file upload during conversation
    - Toggle sync on enable_workspace_files change
    - Streaming response when streaming=True
    """
    try:
        log.info(f"[CHAT] Continuing conversation: {conversation_id}, Streaming: {streaming}")
        
        # 1. Get existing conversation
        conversation = db.get(Conversation, conversation_id)
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found")
        
        # 2. Verify ownership
        if conversation.user_id != user_id:
            raise HTTPException(status_code=403, detail="Unauthorized access to conversation")

        # 3. Check quota before proceeding
        _check_quota(db, user_id)

        # Update flags if changed
        workspace = db.get(Workspace, conversation.workspace_id) if conversation.workspace_id else None
        workspace_file_search_enabled = bool(enable_workspace_files or (workspace and workspace.vector_store_id))
        if workspace_file_search_enabled and not enable_workspace_files:
            log.info(f"[CHAT] Auto-enabled workspace file search for workspace {conversation.workspace_id}")

        conversation.enable_github_mcp = enable_github_mcp
        if github_repo_url is not None:
            conversation.github_repo_url = github_repo_url
        conversation.enable_outlook_mcp = enable_outlook_mcp
        conversation.enable_teams_mcp = enable_teams_mcp
        conversation.enable_sharepoint_mcp = enable_sharepoint_mcp
        db.commit()
        db.refresh(conversation)
        
        # 3. Get agent from conversation. If a team is tagged on this turn,
        # switch the active agent to the team's root and augment its prompt.
        # If a *different* custom agent is tagged on this turn (path agent_id
        # ≠ conversation.agent_id), switch to it so its base_prompt drives
        # the answer — otherwise mentioning @AnotherAgent mid-conversation
        # would silently keep the original agent.
        team_prompt: Optional[str] = None
        active_agent_id: Optional[int] = None
        if team_id:
            team_prompt, root_agent_id = build_team_prompt(db, team_id)
            if root_agent_id:
                active_agent_id = root_agent_id
                log.info(f"[CHAT] Team #{team_id} tagged on continue → using root agent {root_agent_id}")

        if active_agent_id is None and agent_id and agent_id not in ("0", "null", "None", ""):
            try:
                path_agent_id = int(agent_id)
                if str(path_agent_id) != str(conversation.agent_id):
                    if db.get(Agent, path_agent_id):
                        active_agent_id = path_agent_id
                        log.info(
                            f"[CHAT] Agent #{path_agent_id} tagged on continue "
                            f"(was {conversation.agent_id}) → switching active agent"
                        )
            except (TypeError, ValueError):
                pass

        if active_agent_id is None:
            try:
                active_agent_id = int(conversation.agent_id)
            except (TypeError, ValueError):
                raise HTTPException(status_code=400, detail="Invalid agent_id on conversation")

        agent = db.get(Agent, active_agent_id)
        if not agent:
            raise HTTPException(status_code=404, detail="Agent not found")

        # Persist the agent switch on the conversation so subsequent turns
        # keep using the newly tagged agent even if the user doesn't re-mention.
        # Skip when a team is tagged: team-driven turns shouldn't overwrite the
        # underlying conversation agent.
        if not team_id and str(agent.id) != str(conversation.agent_id):
            conversation.agent_id = str(agent.id)
            db.commit()
            db.refresh(conversation)

        bp_preview = (agent.base_prompt or "")[:200].replace("\n", " ⏎ ")
        log.info(
            f"[CHAT] Continue agent: id={agent.id} name={agent.name!r} "
            f"base_prompt_len={len(agent.base_prompt or '')} "
            f"base_prompt_preview={bp_preview!r}"
        )

        if team_prompt:
            try:
                agent.base_prompt = (agent.base_prompt or "") + team_prompt
            except Exception:
                pass

        # Multi-agent ad-hoc tagging on continue (mirrors start_chat).
        if not team_id and extra_agent_ids:
            multi_prompt = build_multi_agent_prompt(db, int(agent.id), extra_agent_ids)
            if multi_prompt:
                try:
                    agent.base_prompt = (agent.base_prompt or "") + multi_prompt
                    log.info(
                        f"[CHAT] Multi-agent ad-hoc context added on continue "
                        f"(primary={agent.id}, extras={extra_agent_ids})"
                    )
                except Exception:
                    pass

        # 4. Handle file upload (if provided)
        file_metadata = None
        non_openai = is_claude_model(model) or is_grok_model(model) or is_nebius_model(model)
        if file:
            file_metadata = await chat_service_v2.handle_file_upload_to_conversation(
                file=file,
                conversation_id=conversation.id,
                db=db,
                using_non_openai=non_openai,
            )

        # 5. Handle toggle state change
        chat_service_v2.handle_workspace_toggle_sync(
            conversation=conversation,
            enable_workspace_files=workspace_file_search_enabled,
            db=db
        )

        # 6. Smart Tool Suggestion — detect if disabled tools would help
        if streaming and not skip_suggestions and message.strip():
            suggestions = chat_service_v2.detect_tool_suggestions(
                message=message,
                enable_web_search=enable_web_search,
                enable_code_interpreter=enable_code_interpreter,
            )
            if suggestions:
                log.info(f"[CHAT] Tool suggestions detected: {[s['tool'] for s in suggestions]}")
                return StreamingResponse(
                    chat_service_v2.stream_tool_suggestions(suggestions),
                    media_type="application/x-ndjson",
                    headers=_conversation_headers(conversation),
                )

        # 7. Resolve sender context (name, email, job_title)
        sender_email, sender_info = _resolve_sender_context(request, user_id, db)
        set_sender_context(sender_email, sender_info)

        # 7b. Multi-agent team orchestration on continue (mirrors start_chat).
        if team_id and streaming and not file and should_use_team_runner(db, team_id):
            log.info(f"[CHAT] Routing to team_runner for team #{team_id} on continue")
            return StreamingResponse(
                stream_team_chat(
                    team_id=team_id,
                    conversation_id=conversation.id,
                    user_id=user_id,
                    user_message=message,
                    model=model,
                    db=db,
                    sender_info=sender_info,
                ),
                media_type="application/x-ndjson",
                headers=_conversation_headers(conversation),
            )

        # 8. Create LangChain agent (with user context in system prompt)
        agent_instance = await chat_service_v2.create_agent_instance(
            agent=agent,
            model=model,
            conversation_id=conversation.id,
            enable_web_search=enable_web_search,
            enable_code_interpreter=enable_code_interpreter,
            db=db,
            streaming=streaming,
            sender_info=sender_info,
        )

        # 9. Run agent - streaming or regular
        if streaming:
            log.info(f"[CHAT] Returning streaming response")
            return StreamingResponse(
                chat_service_v2.stream_agent_response(
                    agent_instance=agent_instance,
                    conversation_id=conversation.id,
                    message=message,
                    db=db,
                    file_metadata=file_metadata,
                    user_id=user_id,
                    model=model,
                ),
                media_type="application/x-ndjson",
                headers=_conversation_headers(conversation),
            )
        else:
            ai_reply = chat_service_v2.run_agent_with_history(
                agent_instance=agent_instance,
                conversation_id=conversation.id,
                message=message,
                db=db,
                file_metadata=file_metadata,
                user_id=user_id,
                model=model,
            )

            log.info(f"[CHAT] Conversation continued successfully")
            
            # Trigger background summarization for non-streaming
            if background_tasks:
                background_tasks.add_task(maybe_summarize_conversation, conversation.id, db)

            return {
                "conversation_id": conversation.id,
                "reply": ai_reply,
                "agent_id": agent.id,
                "workspace_id": conversation.workspace_id,
                "enable_workspace_files": workspace_file_search_enabled,
            }
        
    except HTTPException:
        raise
    except Exception as e:
        log.info(f"[CHAT] Failed to continue conversation: {str(e)}")
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Chat failed: {str(e)}")


