# ai/src/generic_agents/api/routes/chat.py
from fastapi import APIRouter, Depends, File, UploadFile, Form, HTTPException
from sqlalchemy.orm import Session
from typing import Optional

from ...db.models import Conversation
from ...services import agent_service, file_service
from ...services.agent import create_generic_agent, get_chat_history
from ...utils.logger import log

from ai.src.data.db import get_db
from ai.src.platform_core.db.models import Agent
from ai.src.platform_core.services import workspace_service


router = APIRouter(prefix="/agents", tags=["Agents Chat"])


@router.post("/{agent_id}/chat")
async def start_chat(
    agent_id: str,
    user_id: str = Form(...),
    message: str = Form(...),
    model: str = Form(...),
    workspace_id: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    enable_web_search: Optional[bool] = Form(False),
    enable_code_interpreter: Optional[bool] = Form(False),
    enable_workspace_files: Optional[bool] = Form(False),
    db: Session = Depends(get_db),
):
    """
    Start a new conversation with the agent.
    
    Features:
    - Creates new conversation automatically
    - LangChain agent with configurable tools
    - Supports file upload (to conversation vector store)
    - Toggle workspace files access
    """
    try:
        log.info(f"[CHAT] Starting new conversation - Agent: {agent_id}, User: {user_id}")
        
        # 1. Ensure workspace exists
        workspace_id = workspace_id if workspace_id else None
        workspace = workspace_service.ensure_workspace(db, workspace_id, user_id, message)
        log.info(f"[CHAT] Using workspace: {workspace.id}")
        
        # 2. Ensure agent exists
        agent = agent_service.ensure_agent(db, agent_id, workspace.id, user_id, message)
        log.info(f"[CHAT] Using agent: {agent.id}")
        
        # 3. Create new conversation
        conversation = Conversation(
            user_id=user_id,
            client_id="mindstate",  # TODO: Get from request context
            workspace_id=workspace.id,
            agent_id=str(agent.id),
            title=message[:50],  # Use first 50 chars as title
            enable_workspace_files=enable_workspace_files,
        )
        db.add(conversation)
        db.commit()
        db.refresh(conversation)
        log.info(f"[CHAT] Created conversation: {conversation.id}")
        
        # 4. Handle file upload (if provided)
        if file:
            log.info(f"[CHAT] Processing file upload: {file.filename}")
            await file.seek(0)
            file_content = await file.read()
            
            # Upload to OpenAI
            openai_file_id = file_service.upload_file_bytes_to_openai(
                file_bytes=file_content,
                filename=file.filename
            )
            
            # Add to conversation vector store
            file_service.add_file_to_conversation_vector_store(
                conversation_id=conversation.id,
                openai_file_id=openai_file_id,
                db=db
            )
            log.info(f"[CHAT] File uploaded and added to conversation vector store")
        
        # 5. Handle toggle sync (if workspace access enabled and files exist)
        if enable_workspace_files and conversation.openai_file_ids:
            log.info(f"[CHAT] Syncing conversation files to workspace")
            file_service.sync_conversation_files_to_workspace(
                conversation_id=conversation.id,
                db=db
            )
        
        # 6. Get correct vector store for agent
        vector_store_id = file_service.get_agent_vector_store(conversation.id, db)
        enable_file_search = vector_store_id is not None
        
        # 7. Create LangChain agent
        log.info(f"[CHAT] Creating agent with tools - Web:{enable_web_search}, Code:{enable_code_interpreter}, Files:{enable_file_search}")
        agent_instance = create_generic_agent(
            model=model,
            temperature=float(agent.temperature or 0.7),
            base_prompt=agent.base_prompt,
            enable_web_search=enable_web_search,
            enable_code_interpreter=enable_code_interpreter,
            enable_file_search=enable_file_search,
            vector_store_id=vector_store_id,
        )
        
        # 8. Get chat history (empty for new conversation)
        chat_history = get_chat_history(conversation.id)
        chat_history.add_user_message(message)
        
        # 9. Run agent
        log.info(f"[CHAT] Running agent with message: {message[:50]}...")
        messages = chat_history.messages
        result = agent_instance.invoke({"messages": messages})
        
        # 10. Extract AI response
        ai_reply = result["messages"][-1].content if result.get("messages") else "No response"
        
        # 11. Save AI response to history
        chat_history.add_ai_message(ai_reply)
        
        log.info(f"[CHAT] Conversation completed successfully")
        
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
    agent_id: str,
    conversation_id: str,
    user_id: str = Form(...),
    message: str = Form(...),
    model: str = Form("gpt-4o-mini"),
    file: Optional[UploadFile] = File(None),
    enable_web_search: Optional[bool] = Form(False),
    enable_code_interpreter: Optional[bool] = Form(False),
    enable_workspace_files: Optional[bool] = Form(False),
    db: Session = Depends(get_db),
):
    """
    Continue an existing conversation.
    
    Features:
    - Maintains conversation history via SQLChatMessageHistory
    - Supports file upload during conversation
    - Toggle sync on enable_workspace_files change
    """
    try:
        log.info(f"[CHAT] Continuing conversation: {conversation_id}")
        
        # 1. Get existing conversation
        conversation = db.get(Conversation, conversation_id)
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found")
        
        # 2. Verify ownership
        if conversation.user_id != user_id:
            raise HTTPException(status_code=403, detail="Unauthorized access to conversation")
        
        # 3. Get agent
        agent = db.get(Agent, int(agent_id))
        if not agent:
            raise HTTPException(status_code=404, detail="Agent not found")
        
        # 4. Handle file upload (if provided)
        if file:
            log.info(f"[CHAT] Processing file upload: {file.filename}")
            await file.seek(0)
            file_content = await file.read()
            
            # Upload to OpenAI
            openai_file_id = file_service.upload_file_bytes_to_openai(
                file_bytes=file_content,
                filename=file.filename
            )
            
            # Add to conversation vector store
            file_service.add_file_to_conversation_vector_store(
                conversation_id=conversation.id,
                openai_file_id=openai_file_id,
                db=db
            )
            log.info(f"[CHAT] File uploaded and added to conversation vector store")
        
        # 5. Handle toggle state change
        if enable_workspace_files and not conversation.enable_workspace_files:
            # Toggle just turned ON - sync files
            log.info(f"[CHAT] Toggle enabled - syncing conversation files to workspace")
            file_service.sync_conversation_files_to_workspace(
                conversation_id=conversation.id,
                db=db
            )
        
        # Update toggle state
        conversation.enable_workspace_files = enable_workspace_files
        db.commit()
        
        # 6. Get correct vector store for agent
        vector_store_id = file_service.get_agent_vector_store(conversation.id, db)
        enable_file_search = vector_store_id is not None
        
        # 7. Create LangChain agent
        log.info(f"[CHAT] Creating agent with tools - Web:{enable_web_search}, Code:{enable_code_interpreter}, Files:{enable_file_search}")
        agent_instance = create_generic_agent(
            model=model,
            temperature=float(agent.temperature or 0.7),
            base_prompt=agent.base_prompt,
            enable_web_search=enable_web_search,
            enable_code_interpreter=enable_code_interpreter,
            enable_file_search=enable_file_search,
            vector_store_id=vector_store_id,
        )
        
        # 8. Get chat history (includes previous messages)
        chat_history = get_chat_history(conversation.id)
        chat_history.add_user_message(message)
        
        # 9. Run agent
        log.info(f"[CHAT] Running agent with message: {message[:50]}...")
        messages = chat_history.messages
        result = agent_instance.invoke({"messages": messages})
        
        # 10. Extract AI response
        ai_reply = result["messages"][-1].content if result.get("messages") else "No response"
        
        # 11. Save AI response to history
        chat_history.add_ai_message(ai_reply)
        
        log.info(f"[CHAT] Conversation continued successfully")
        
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
