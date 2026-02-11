# ai/src/generic_agents/api/routes/chat.py
from fastapi import APIRouter, BackgroundTasks, Depends, File, UploadFile, Form, HTTPException, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from typing import Optional

from ...db.models import Conversation
from ...services import agent_service, chat_service_v2
from ...services.summarizer import maybe_summarize_conversation
from ...utils.logger import log

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import Agent
from ai.src.platform_core.services import workspace_service
from ai.src.platform_core.services.title_service import generate_conversation_title


router = APIRouter(prefix="/agents", tags=["Agents Chat"])


@router.post("/{agent_id}/chat")
async def start_chat(
    request: Request,  # ADD: To access headers
    agent_id: str,
    user_id: str = Form(...),
    message: str = Form(...),
    model: str = Form(...),
    workspace_id: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    enable_web_search: Optional[bool] = Form(False),
    enable_code_interpreter: Optional[bool] = Form(False),
    enable_workspace_files: Optional[bool] = Form(False),
    enable_drive: Optional[bool] = Form(False),
    streaming: Optional[bool] = Form(True),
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
        
        # 1. Ensure workspace exists
        workspace_id = workspace_id if workspace_id else None
        workspace = workspace_service.ensure_workspace(db, workspace_id, user_id, message)
        log.info(f"[CHAT] Using workspace: {workspace.id}")
        
        # 2. Ensure agent exists
        agent = agent_service.ensure_agent(db, agent_id, workspace.id, user_id)
        log.info(f"[CHAT] Using agent: {agent.id}")
        
        # 3. Create new conversation
        conversation = Conversation(
            user_id=user_id,
            client_id="mindstate",  # TODO: Get from request context
            workspace_id=workspace.id,
            agent_id=str(agent.id),
            title=generate_conversation_title(message),
            enable_workspace_files=enable_workspace_files,
        )
        db.add(conversation)
        db.commit()
        db.refresh(conversation)
        log.info(f"[CHAT] Created conversation: {conversation.id}")
        
        # 4. Handle file upload (if provided)
        file_metadata = None
        if file:
            file_metadata = await chat_service_v2.handle_file_upload_to_conversation(
                file=file,
                conversation_id=conversation.id,
                db=db
            )
        
        # 5. Handle toggle sync (if workspace access enabled and files exist)
        if enable_workspace_files and conversation.openai_file_ids:
            chat_service_v2.handle_workspace_toggle_sync(
                conversation=conversation,
                enable_workspace_files=enable_workspace_files,
                db=db
            )
        

        # Extract Keycloak token from Authorization header (for Microsoft integration)
        keycloak_token = None
        if enable_drive:
            auth_header = request.headers.get("Authorization")
            if auth_header and auth_header.startswith("Bearer "):
                keycloak_token = auth_header.split(" ", 1)[1]
                log.info(f"[CHAT] Extracted Keycloak token for drive integration")
            else:
                log.warning(f"[CHAT] Drive enabled but no Authorization header found")

        # 6. Create LangChain agent
        agent_instance = await chat_service_v2.create_agent_instance(
            agent=agent,
            model=model,
            conversation_id=conversation.id,
            enable_web_search=enable_web_search,
            enable_code_interpreter=enable_code_interpreter,
            db=db,
            enable_drive=enable_drive,
            streaming=streaming,
            user_id=user_id,
            keycloak_token=keycloak_token,  # Pass token for Microsoft integration
        )
        
        # 7. Run agent - streaming or regular
        if streaming:
            log.info(f"[CHAT] Returning streaming response")
            return StreamingResponse(
                chat_service_v2.stream_agent_response(
                    agent_instance=agent_instance,
                    conversation_id=conversation.id,
                    message=message,
                    db=db,
                    file_metadata=file_metadata,
                ),
                media_type="text/plain",
                headers={"X-Conversation-Id": conversation.id}
            )
        else:
            ai_reply = await chat_service_v2.run_agent_with_history(
                agent_instance=agent_instance,
                conversation_id=conversation.id,
                message=message,
                db=db,
                file_metadata=file_metadata,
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
                "enable_workspace_files": enable_workspace_files,
            }
        
    except Exception as e:
        log.info(f"[CHAT] Failed to start conversation: {str(e)}")
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Chat failed: {str(e)}")


@router.post("/{agent_id}/chat/{conversation_id}")
async def continue_chat(
    request: Request,  # ADD: To access headers
    conversation_id: str,
    user_id: str = Form(...),
    message: str = Form(...),
    model: str = Form(...),
    file: Optional[UploadFile] = File(None),
    enable_web_search: Optional[bool] = Form(False),
    enable_code_interpreter: Optional[bool] = Form(False),
    enable_workspace_files: Optional[bool] = Form(False),
    enable_drive: Optional[bool] = Form(False),
    streaming: Optional[bool] = Form(True),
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
        
        # 3. Get agent from conversation (ignore path agent_id - backend handles it)
        agent = db.get(Agent, int(conversation.agent_id))
        if not agent:
            raise HTTPException(status_code=404, detail="Agent not found")
        
        # 4. Handle file upload (if provided)
        file_metadata = None
        if file:
            file_metadata = await chat_service_v2.handle_file_upload_to_conversation(
                file=file,
                conversation_id=conversation.id,
                db=db
            )
        
        # 5. Handle toggle state change
        chat_service_v2.handle_workspace_toggle_sync(
            conversation=conversation,
            enable_workspace_files=enable_workspace_files,
            db=db
        )
        

        # Extract Keycloak token from Authorization header (for Microsoft integration)
        keycloak_token = None
        if enable_drive:
            auth_header = request.headers.get("Authorization")
            if auth_header and auth_header.startswith("Bearer "):
                keycloak_token = auth_header.split(" ", 1)[1]
                log.info(f"[CHAT] Extracted Keycloak token for drive integration")
            else:
                log.warning(f"[CHAT] Drive enabled but no Authorization header found")

        # 6. Create LangChain agent
        agent_instance = await chat_service_v2.create_agent_instance(
            agent=agent,
            model=model,
            conversation_id=conversation.id,
            enable_web_search=enable_web_search,
            enable_code_interpreter=enable_code_interpreter,
            db=db,
            enable_drive=enable_drive,
            streaming=streaming,
            user_id=user_id,
            keycloak_token=keycloak_token,  # Pass token for Microsoft integration
        )
        
        # 7. Run agent - streaming or regular
        if streaming:
            log.info(f"[CHAT] Returning streaming response")
            return StreamingResponse(
                chat_service_v2.stream_agent_response(
                    agent_instance=agent_instance,
                    conversation_id=conversation.id,
                    message=message,
                    db=db,
                    file_metadata=file_metadata,
                ),
                media_type="text/plain",
                headers={"X-Conversation-Id": conversation.id}
            )
        else:
            ai_reply = await chat_service_v2.run_agent_with_history(
                agent_instance=agent_instance,
                conversation_id=conversation.id,
                message=message,
                db=db,
                file_metadata=file_metadata,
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
                "enable_workspace_files": enable_workspace_files,
            }
        
    except HTTPException:
        raise
    except Exception as e:
        log.info(f"[CHAT] Failed to continue conversation: {str(e)}")
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Chat failed: {str(e)}")
