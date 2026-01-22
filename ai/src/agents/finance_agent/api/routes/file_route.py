# ai/src/agents/finance_agent/api/routes/file_route.py
from fastapi import APIRouter, File, Form, UploadFile, HTTPException, Depends
from uuid import uuid4
from pathlib import Path
import tempfile
import json
from pydantic import BaseModel
from typing import Any, Optional, Dict, List
from sqlalchemy.orm import Session
from sqlalchemy import text

from ...services.agent_r import FinanceBotAgent
from ...services.file_service import file_service
from ...services import session_manager
# TODO: Re-enable after fixing langchain import issue
# from ...services.file_validator import validate_finance_file, smart_column_mapping
from ...utils.logger import log
from ai.src.data.db import get_db

router = APIRouter(prefix="/api/finance_agent", tags=["Finance Agent"])


class StartSessionResponse(BaseModel):
    session_id: str
    file_id: str
    message: str = "Session started – agent ready!"

class AskResponse(BaseModel):
    session_id: str
    result: str
    task: str
    kpis: Optional[Dict[str, Any]] = None
    pdf_url: Optional[str] = None

class Message(BaseModel):
    role: str
    content: str
    task: Optional[str] = None
    kpis: Optional[Dict[str, Any]] = None
    pdf_url: Optional[str] = None

class HistoryResponse(BaseModel):
    session_id: str
    messages: List[Message]


@router.post("/initialize", response_model=StartSessionResponse)
async def upload_and_start_session(
    file: UploadFile = File(...),
    sheet_name: str = Form("Sheet1"),
    db: Session = Depends(get_db)
):
    if not file.filename:
        raise HTTPException(400, "No file selected")

    file_bytes = await file.read()
    suffix = Path(file.filename).suffix or ".xlsx"
    temp_path = Path(tempfile.gettempdir()) / f"{uuid4()}{suffix}"
    temp_path.write_bytes(file_bytes)

    try:
        # Validate file type
        allowed_extensions = ['.xlsx', '.xls', '.csv']
        if suffix.lower() not in allowed_extensions:
            raise HTTPException(
                status_code=400, 
                detail=f"File type not supported. Please upload Excel (.xlsx, .xls) or CSV (.csv) files. Got: {suffix}"
            )
        
        # TODO: Re-enable LLM validation after fixing langchain import
        # # 🔍 STEP 1: Use LLM to validate if this is a finance file
        # log.info("🔍 Validating if file contains financial data...")
        # is_valid, validation_message, detected_columns = validate_finance_file(
        #     file_path=str(temp_path),
        #     file_extension=suffix.lower().replace('.', '')
        # )
        # 
        # if not is_valid:
        #     # Not a finance file - return friendly error message
        #     raise HTTPException(
        #         status_code=400,
        #         detail=validation_message
        #     )
        # 
        # log.info(f"✅ Finance file validated: {validation_message}")
        # log.info(f"📊 Detected columns: {detected_columns}")
        
        # Process file to get JSON metadata
        try:
            processed_json = file_service.process_financial_file(
                file_path=str(temp_path),
                sheet_name=sheet_name
                # detected_columns=detected_columns  # TODO: Re-enable after langchain fix
            )
        except ValueError as ve:
            # Handle validation errors (e.g., no valid data)
            raise HTTPException(status_code=400, detail=f"❌ File validation error: {str(ve)}")
        except Exception as proc_error:
            # Handle processing errors
            log.error(f"File processing error: {str(proc_error)}", exc_info=True)
            raise HTTPException(
                status_code=400, 
                detail=f"❌ Could not process file: {str(proc_error)}. Please ensure it's a valid financial data file."
            )

        # 3️⃣ Save file + metadata to DB
        db_file_id = file_service.save_file_db(
            db=db,
            file_bytes=file_bytes,
            filename=file.filename,
            processed_json=processed_json,
            sheet_name=sheet_name
        )
        log.info(f"✅ File saved to DB with ID: {db_file_id}")

        # 3️⃣ Upload to MinIO
        upload_result = file_service.upload_to_storage(
            file_path=str(temp_path),
            object_name=f"{uuid4()}_{file.filename}",
            presign=True,
            expires=7 * 24 * 3600
        )
        file_id = upload_result["file_id"]
        log.info(f"File uploaded to MinIO: {file_id}")

        # 4️⃣ Create session & initialize agent
        session_id = str(uuid4())
        agent = FinanceBotAgent(file_id=file_id, session_id=session_id)
        agent.load_context(session_id=session_id, sheet_name=sheet_name)
        session_manager.create_session(session_id, agent, file_id)

        log.info(f"Session initialized successfully: {session_id}")

        return StartSessionResponse(
            session_id=session_id,
            file_id=file_id,
            message="File uploaded & agent ready with loaded financial data!"
        )

    except HTTPException:
        # Re-raise HTTPExceptions
        raise
    except Exception as e:
        log.error(f"Initialize failed: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Server error: {str(e)}")
    finally:
        temp_path.unlink(missing_ok=True)


@router.post("/ask", response_model=AskResponse)
def ask_question(
    session_id: str = Form(...),
    user_query: str = Form(...),
    sheet_name: str = Form("Sheet1")
):
    session = session_manager.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found. Please upload a file first.")

    agent = session["agent"]

    # Normalize agent state/context
    for attr in ["state", "context", "input_data", "financial_data", "payload"]:
        if hasattr(agent, attr):
            val = getattr(agent, attr)
            if isinstance(val, str):
                try:
                    setattr(agent, attr, json.loads(val))
                except Exception as e:
                    log.error(f"Failed to parse {attr} JSON: {e}")

    try:
        agent_response = agent.run(user_query=user_query, sheet_name=sheet_name)
        if "error" in agent_response:
            raise HTTPException(status_code=500, detail=agent_response.get("error", "Unknown error"))

        task = agent_response.get("task", "chat")
        result_data = agent_response.get("result", {})

        result = ""
        kpis = None
        pdf_url = None

        if task == "analyse_transactions":
            kpis = result_data.get("kpis_json")
            result = result_data.get("summary", "KPIs analyzed successfully.")
        elif task == "generate_daily_report":
            pdf_url = result_data.get("pdf_url")
            result = f"PDF report generated successfully at {pdf_url}."
        elif task == "summarize_kpis":
            result = result_data.get("response", "KPIs summarized.")
        else:
            result = result_data.get("response", "Response generated.")

        return AskResponse(
            session_id=session_id,
            result=result,
            task=task,
            kpis=kpis,
            pdf_url=pdf_url
        )

    except Exception as e:
        log.error(f"Ask failed: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/history/{session_id}", response_model=HistoryResponse)
def get_finance_bot_history(session_id: str, db: Session = Depends(get_db)):
    try:
        sql = text(
            "SELECT message FROM finance_agent "
            "WHERE session_id = :sid ORDER BY id ASC"
        )
        rows = db.execute(sql, {"sid": session_id}).fetchall()

        if not rows:
            raise HTTPException(404, detail="Aucun historique trouvé pour cette session.")

        messages = []

        for (raw_json,) in rows:
            try:
                msg = json.loads(raw_json)
            except json.JSONDecodeError:
                log.warning(f"JSON invalide dans l'historique session {session_id}")
                continue

            # Extraction prudente des champs
            msg_type   = msg.get("type", "unknown")
            data       = msg.get("data", {}) or {}
            content    = data.get("content", "")
            add_kwargs = data.get("additional_kwargs", {}) or {}
            metadata   = msg.get("metadata", {}) or {}

            # Gestion des différents formats possibles de content
            if isinstance(content, str):
                display_content = content
            elif isinstance(content, list):
                display_content = " ".join(
                    item.get("text", str(item)) for item in content
                    if isinstance(item, dict)
                ).strip()
            elif isinstance(content, dict):
                display_content = content.get("text", str(content))
            else:
                display_content = str(content) if content is not None else ""

            # Détermination du rôle
            if "human" in msg_type.lower() or msg_type == "human":
                role = "user"
            elif "ai" in msg_type.lower() or msg_type in ("ai", "assistant"):
                role = "assistant"
            elif msg_type in ("tool", "function"):
                role = "tool"
            else:
                role = "assistant"  # fallback raisonnable

            # Message de base
            mapped = {
                "role": role,
                "content": display_content or "[Contenu non disponible]",
                "task": None,
                "kpis": None,
                "pdf_url": None
            }

            # Enrichissement pour les messages assistant/tool
            if role in ("assistant", "tool"):
                custom_result = None

                # Plusieurs endroits possibles où les données custom peuvent être stockées
                if isinstance(add_kwargs.get("result"), dict):
                    custom_result = add_kwargs["result"]
                elif "task" in add_kwargs:
                    custom_result = add_kwargs
                elif isinstance(metadata.get("result"), dict):
                    custom_result = metadata["result"]

                if isinstance(custom_result, dict):
                    task = custom_result.get("task")
                    if task:
                        mapped["task"] = task

                    inner = custom_result.get("result", {}) or custom_result

                    # Meilleur texte possible
                    better_text = (
                        inner.get("summary")
                        or inner.get("response")
                        or inner.get("text")
                        or display_content
                    )
                    if better_text and better_text.strip():
                        mapped["content"] = better_text

                    # Champs structurés selon la tâche
                    if task == "analyse_transactions":
                        kpis_data = (
                            inner.get("kpis_json")
                            or inner.get("kpis")
                            or custom_result.get("kpis_json")
                        )
                        if isinstance(kpis_data, dict):
                            mapped["kpis"] = kpis_data

                    elif task == "generate_daily_report":
                        pdf = (
                            inner.get("pdf_url")
                            or custom_result.get("pdf_url")
                            or custom_result.get("url")
                        )
                        if pdf:
                            mapped["pdf_url"] = pdf

            messages.append(Message(**mapped))

        return HistoryResponse(session_id=session_id, messages=messages)

    except Exception as e:
        log.exception(f"Erreur endpoint history - session {session_id}")
        raise HTTPException(
            status_code=500,
            detail=f"Impossible de charger l'historique : {str(e)}"
        )