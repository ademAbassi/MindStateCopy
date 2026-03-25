# ai/src/agents/finance_agent2/api/routes/chat_routes.py
from typing import Annotated, Optional, List

from fastapi import APIRouter, UploadFile, File, Form, Depends, Query, HTTPException, Request
from fastapi.responses import StreamingResponse, FileResponse
from pydantic import BeforeValidator
from pydantic.json_schema import SkipJsonSchema
from sqlalchemy.orm import Session

from ...services.agent import empty_str_to_none
from ...services.finance_chat_service import (
    create_conversation, 
    get_conversation, 
    list_conversations,
    delete_conversation, 
    run_agent_with_history, 
    process_uploaded_file,
    stream_agent_response
)
from ...services.chat_service import build_chat_response
from ...services.history_service import get_session_history
from ...tools.finance_tool import get_finance_context
from ...tools.chart_tool import get_charts, clear_charts, get_charts_from_db
from ...tools.report_tool import get_report, clear_report
from ...api.schemas.finance_agent import (
    ChatResponse, 
    ConversationResponse, 
    ConversationListResponse, 
    HistoryResponse,
    Message,
    ChartData
)
from ...utils.logger import log

from ai.src.data.db import get_db


router = APIRouter(prefix="/api/finance-agent/v2", tags=["Finance Agent V2"])


def extract_charts_for_response(conversation_id: str) -> List[ChartData]:
    """Extract charts generated during this request."""
    charts = get_charts(conversation_id)
    chart_data_list = []
    for chart in charts:
        chart_data_list.append(ChartData(
            id=chart["id"],
            type=chart["type"],
            title=chart["title"],
            plotly_json=chart["plotly_json"]
        ))
    # Clear charts after extracting (so next request starts fresh)
    clear_charts(conversation_id)
    return chart_data_list


@router.post("/chat", response_model=ChatResponse)
async def start_chat(
    request: Request,
    user_id: str = Form(...),
    message: str = Form(...),
    file: Annotated[
        UploadFile | SkipJsonSchema[None],
        File(description="Optional Excel/CSV file to upload for analysis"),
        BeforeValidator(empty_str_to_none),
    ] = None,
    streaming: Optional[bool] = Form(False),
    db: Session = Depends(get_db),
):
    """
    Start a new conversation with optional file upload.
    
    - Creates a new FinanceConversation in the database
    - If a file is uploaded, processes it and makes it available for analysis
    - Runs the agent with the initial message
    - Returns the agent's response along with any generated charts
    
    Supported file types: CSV, XLSX, XLS
    """
    log.info(f"[CHAT_ROUTES] Starting new conversation for user: {user_id}, Streaming: {streaming}")

    # Set BASE_URL dynamically from the real request host
    import ai.src.agents.finance_agent_2.config as finance_config
    finance_config.BASE_URL = f"{request.url.scheme}://{request.url.netloc}"

    # Create conversation
    conversation = create_conversation(user_id=user_id, title=message, db=db)
    
    file_context = None
    file_received = False
    
    # Handle file upload if provided
    if file and file.filename:
        try:
            file_result = await process_uploaded_file(
                file=file,
                conversation_id=conversation.id,
                db=db
            )
            file_received = True
            file_context = f"[File uploaded: {file.filename} with {file_result['rows']} rows and {len(file_result['columns'])} columns]"
            log.info(f"[CHAT_ROUTES] File processed: {file.filename}")
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        except Exception as e:
            log.error(f"[CHAT_ROUTES] File processing error: {e}")
            raise HTTPException(status_code=400, detail=f"Failed to process file: {str(e)}")
    
    # Run the agent
    try:
        if streaming:
            log.info(f"[CHAT_ROUTES] Returning streaming response")
            return StreamingResponse(
                stream_agent_response(
                    conversation_id=conversation.id,
                    user_message=message,
                    db=db,
                    file_context=file_context
                ),
                media_type="text/plain",
                headers={"X-Conversation-Id": conversation.id}
            )

        response_text = run_agent_with_history(
            conversation_id=conversation.id,
            user_message=message,
            db=db,
            file_context=file_context
        )
        
        # Extract any charts generated
        charts = extract_charts_for_response(conversation.id)
        
        return ChatResponse(
            conversation_id=conversation.id,
            response=response_text,
            file_received=file_received,
            charts=charts if charts else None
        )
    except Exception as e:
        log.error(f"[CHAT_ROUTES] Agent error: {e}")
        raise HTTPException(status_code=500, detail=f"Agent error: {str(e)}")


@router.post("/chat/{conversation_id}", response_model=ChatResponse)
async def continue_chat(
    conversation_id: str,
    request: Request,
    message: str = Form(...),
    file: Annotated[
        UploadFile | SkipJsonSchema[None],
        File(description="Optional Excel/CSV file to upload for analysis"),
        BeforeValidator(empty_str_to_none),
    ] = None,
    streaming: Optional[bool] = Form(False),
    db: Session = Depends(get_db),
):
    """
    Continue an existing conversation.
    
    You can upload a new file at any point in the conversation.
    The new file will replace any previously uploaded file for analysis.
    """
    log.info(f"[CHAT_ROUTES] Continuing conversation: {conversation_id}, Streaming: {streaming}")

    # Set BASE_URL dynamically from the real request host
    import ai.src.agents.finance_agent_2.config as finance_config
    finance_config.BASE_URL = f"{request.url.scheme}://{request.url.netloc}"

    conversation = get_conversation(conversation_id=conversation_id, db=db)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    file_context = None
    file_received = False
    
    # Handle file upload if provided
    if file and file.filename:
        try:
            file_result = await process_uploaded_file(
                file=file,
                conversation_id=conversation_id,
                db=db
            )
            file_received = True
            file_context = f"[New file uploaded: {file.filename} with {file_result['rows']} rows and {len(file_result['columns'])} columns]"
            log.info(f"[CHAT_ROUTES] File processed: {file.filename}")
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        except Exception as e:
            log.error(f"[CHAT_ROUTES] File processing error: {e}")
            raise HTTPException(status_code=400, detail=f"Failed to process file: {str(e)}")
    
    # Run the agent
    try:
        if streaming:
            log.info(f"[CHAT_ROUTES] Returning streaming response")
            return StreamingResponse(
                stream_agent_response(
                    conversation_id=conversation_id,
                    user_message=message,
                    db=db,
                    file_context=file_context
                ),
                media_type="text/plain",
                headers={"X-Conversation-Id": conversation_id}
            )

        response_text = run_agent_with_history(
            conversation_id=conversation_id,
            user_message=message,
            db=db,
            file_context=file_context
        )
        
        # Extract any charts generated
        charts = extract_charts_for_response(conversation_id)
        
        return ChatResponse(
            conversation_id=conversation_id,
            response=response_text,
            file_received=file_received,
            charts=charts if charts else None
        )
    except Exception as e:
        log.error(f"[CHAT_ROUTES] Agent error: {e}")
        raise HTTPException(status_code=500, detail=f"Agent error: {str(e)}")


@router.get("/conversations", response_model=ConversationListResponse)
async def get_conversations(
    user_id: str = Query(...),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List all conversations for a user.
    """
    conversations, total = list_conversations(user_id=user_id, limit=limit, offset=offset, db=db)
    
    return ConversationListResponse(
        conversations=[
            ConversationResponse(
                id=c.id,
                user_id=c.user_id,
                title=c.title,
                created_at=c.created_at,
                updated_at=c.updated_at,
                has_uploaded_file=c.uploaded_file_path is not None or c.uploaded_filename is not None
            )
            for c in conversations
        ],
        total=total,
        limit=limit,
        offset=offset
    )


@router.get("/conversations/{conversation_id}", response_model=ConversationResponse)
async def get_conversation_detail(
    conversation_id: str,
    db: Session = Depends(get_db),
):
    """
    Get details of a specific conversation.
    """
    conversation = get_conversation(conversation_id=conversation_id, db=db)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    # Check if there's data loaded in context
    has_data = get_finance_context(conversation_id) is not None
    
    return ConversationResponse(
        id=conversation.id,
        user_id=conversation.user_id,
        title=conversation.title,
        created_at=conversation.created_at,
        updated_at=conversation.updated_at,
        has_uploaded_file=has_data or conversation.uploaded_filename is not None
    )


def clean_message_content(content: str) -> str:
    """
    Remove internal metadata and system tags from message content for UI display.
    Specifically removes [INTERNAL KNOWLEDGE BASE] and [File uploaded] tags.
    """
    import re
    
    # 1. Remove [INTERNAL KNOWLEDGE BASE] block (including trailing newlines)
    content = re.sub(r'\[INTERNAL KNOWLEDGE BASE\]:.*?\n\n', '', content, flags=re.DOTALL)
    
    # 2. Remove [File uploaded] or [New file uploaded] blocks
    content = re.sub(r'\[(New )?file uploaded:.*?\]\n\n', '', content, flags=re.DOTALL)
    
    # 3. Remove "User message: " prefix if it exists (at start of string or after a newline)
    content = re.sub(r'(^|\n)User message: ', r'\1', content)
    
    return content.strip()


@router.delete("/conversations/{conversation_id}")
async def delete_conversation_endpoint(
    conversation_id: str,
    db: Session = Depends(get_db),
):
    """
    Delete a conversation and its history.
    """
    success = delete_conversation(conversation_id=conversation_id, db=db)
    if not success:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    return {"message": "Conversation deleted successfully"}


@router.get("/conversations/{conversation_id}/history", response_model=HistoryResponse)
async def get_history(
    conversation_id: str,
    db: Session = Depends(get_db),
):
    """
    Get conversation history.
    Returns messages AND any charts that were generated during this conversation.
    """
    conversation = get_conversation(conversation_id=conversation_id, db=db)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    history = get_session_history(conversation_id)
    messages = history.messages
    
    # Load persisted charts from database
    saved_charts = get_charts_from_db(conversation_id)
    chart_data_list = [
        ChartData(
            id=c["id"],
            type=c["type"],
            title=c["title"],
            plotly_json=c["plotly_json"],
        )
        for c in saved_charts
        if c.get("plotly_json")
    ] or None
    
    # Clean user messages to hide internal metadata
    processed_messages = []
    for m in messages:
        role = "user" if m.type == "human" else "assistant"
        content = m.content
        if role == "user":
            content = clean_message_content(content)
        processed_messages.append(Message(role=role, content=content))
    
    return HistoryResponse(
        conversation_id=conversation_id,
        messages=processed_messages,
        count=len(messages),
        charts=chart_data_list,
    )

@router.get("/charts/{conversation_id}/{filename}")
async def get_chart(conversation_id: str, filename: str):
    """
    Serve a generated chart file.
    """
    from ...config import TEMP_DIR
    import os
    
    chart_path = TEMP_DIR / "charts" / conversation_id / filename
    if not chart_path.exists():
        # Fallback check
        fallback_path = Path("exports/charts") / filename
        if not fallback_path.exists():
             raise HTTPException(status_code=404, detail="Chart not found")
        chart_path = fallback_path
        
    return FileResponse(chart_path)


@router.get("/reports/{conversation_id}/{filename}")
async def get_report_file(conversation_id: str, filename: str):
    """
    Serve a generated PDF report file.
    """
    from ...config import TEMP_DIR

    report_path = TEMP_DIR / "reports" / conversation_id / filename
    if not report_path.exists():
        raise HTTPException(status_code=404, detail="Report not found")

    return FileResponse(
        report_path,
        media_type="application/pdf",
        headers={"Content-Disposition": f"inline; filename={filename}"},
    )
