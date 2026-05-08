import re
from datetime import datetime
from typing import Iterable, Optional

from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from ai.src.data.db import SessionLocal
from ai.src.generic_agents.db.models import Conversation, UserMemory
from ai.src.generic_agents.utils.logger import log


MEMORY_TYPES = {"preference", "fact", "instruction", "project_context"}

SENSITIVE_PATTERNS = [
    r"\b(password|mot\s+de\s+passe|passcode|secret|token|api[_\s-]?key|auth[_\s-]?token|bearer)\b",
    r"\b(twilio|stripe|openai|anthropic|nebius|minimax|aws|azure|gcp)\b.*\b(key|secret|token|sid)\b",
    r"\b\d{13,19}\b",  # card-like number
    r"\b\d{3}-\d{2}-\d{4}\b",  # SSN-like
    r"\b(sant[eé]|medical|m[eé]dical|diagnostic|traitement|maladie)\b",
]

INSTRUCTION_PATTERNS = [
    r"\b(r[eé]ponds?|r[eé]pondez|answer)\b.*\b(court|long|d[eé]taill[eé]|direct|fran[cç]ais|anglais|sources?)\b",
    r"\b(toujours|never|jamais|always)\b.{0,120}",
    r"\b(je pr[eé]f[eè]re|j'aime que|je veux que|i prefer|i like you to)\b.{0,160}",
]

FACT_PATTERNS = [
    r"\b(je suis|mon r[oô]le est|je travaille chez|notre entreprise|my role is|i work at)\b.{0,160}",
    r"\b(client|entreprise|soci[eé]t[eé]|company)\b.{0,140}",
    r"\b(ma|mon|mes|notre|nos)\s+[\w\s'\-]{1,50}\s+(s['’]appelle|sont|est|sont nomm[eé]s?)\b.{0,140}",
    r"\b(my|our)\s+(mother|father|parent|wife|husband|son|daughter|company|manager|boss|team)\s+(is|is called|name is|names are)\b.{0,140}",
    r"\b(j'habite|je vis|i live|i am based)\b.{0,140}",
]

PROJECT_PATTERNS = [
    r"\b(objectif|d[eé]cision|glossaire|deadline|livrable|contexte projet|project goal|decision|deliverable)\b.{0,180}",
]


def _is_sensitive(text: str) -> bool:
    lowered = text.lower()
    return any(re.search(pattern, lowered, re.IGNORECASE) for pattern in SENSITIVE_PATTERNS)


def _clean_snippet(text: str) -> str:
    text = re.sub(r"\s+", " ", text or "").strip()
    return text[:500]


def _is_question(text: str) -> bool:
    lowered = (text or "").strip().lower()
    if lowered.endswith("?"):
        return True
    return bool(re.match(r"^(comment|quel|quelle|quels|quelles|qui|où|ou|pourquoi|combien|est-ce|what|who|where|why|how)\b", lowered))


def _looks_duplicate(db: Session, user_id: str, content: str, workspace_id: Optional[str], agent_id: Optional[str]) -> bool:
    normalized = content.lower().strip()
    existing = (
        db.query(UserMemory)
        .filter(
            UserMemory.user_id == user_id,
            UserMemory.is_active.is_(True),
            UserMemory.workspace_id == workspace_id,
            UserMemory.agent_id == agent_id,
        )
        .order_by(UserMemory.updated_at.desc())
        .limit(60)
        .all()
    )
    return any((memory.content or "").lower().strip() == normalized for memory in existing)


def create_memory(
    db: Session,
    *,
    user_id: str,
    content: str,
    memory_type: str = "preference",
    client_id: Optional[str] = None,
    workspace_id: Optional[str] = None,
    agent_id: Optional[str] = None,
    source_conversation_id: Optional[str] = None,
    confidence: float = 0.75,
) -> UserMemory:
    content = _clean_snippet(content)
    memory_type = memory_type if memory_type in MEMORY_TYPES else "preference"
    if not user_id or not content:
        raise ValueError("user_id and content are required")
    if _is_sensitive(content):
        raise ValueError("memory content looks sensitive")

    row = UserMemory(
        user_id=user_id,
        client_id=client_id,
        workspace_id=workspace_id,
        agent_id=agent_id,
        type=memory_type,
        content=content,
        confidence=max(0.0, min(1.0, float(confidence))),
        source_conversation_id=source_conversation_id,
        is_active=True,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def list_memories(
    db: Session,
    *,
    user_id: str,
    client_id: Optional[str] = None,
    workspace_id: Optional[str] = None,
    agent_id: Optional[str] = None,
    include_inactive: bool = False,
    limit: int = 100,
) -> list[UserMemory]:
    query = db.query(UserMemory).filter(UserMemory.user_id == user_id)
    if client_id:
        query = query.filter(or_(UserMemory.client_id == client_id, UserMemory.client_id.is_(None)))
    if workspace_id is not None:
        query = query.filter(UserMemory.workspace_id == workspace_id)
    if agent_id is not None:
        query = query.filter(UserMemory.agent_id == agent_id)
    if not include_inactive:
        query = query.filter(UserMemory.is_active.is_(True))
    return query.order_by(UserMemory.updated_at.desc(), UserMemory.created_at.desc()).limit(limit).all()


def get_relevant_memories(
    db: Session,
    *,
    user_id: str,
    client_id: Optional[str] = None,
    workspace_id: Optional[str] = None,
    agent_id: Optional[str] = None,
    limit: int = 12,
) -> list[UserMemory]:
    if not user_id:
        return []

    filters = [
        UserMemory.user_id == user_id,
        UserMemory.is_active.is_(True),
    ]
    if client_id:
        filters.append(or_(UserMemory.client_id == client_id, UserMemory.client_id.is_(None)))
    filters.append(or_(UserMemory.workspace_id == workspace_id, UserMemory.workspace_id.is_(None)))
    filters.append(or_(UserMemory.agent_id == agent_id, UserMemory.agent_id.is_(None)))

    memories = (
        db.query(UserMemory)
        .filter(and_(*filters))
        .order_by(UserMemory.confidence.desc(), UserMemory.last_used_at.desc().nullslast(), UserMemory.updated_at.desc())
        .limit(limit)
        .all()
    )
    if memories:
        now = datetime.utcnow()
        for memory in memories:
            memory.last_used_at = now
        try:
            db.commit()
        except Exception:
            db.rollback()
    return memories


def format_memories_for_prompt(memories: Iterable[UserMemory]) -> Optional[str]:
    rows = list(memories)
    if not rows:
        return None

    labels = {
        "preference": "Préférence utilisateur",
        "instruction": "Instruction durable",
        "fact": "Fait utile",
        "project_context": "Contexte workspace/projet",
    }
    lines = [
        "[MEMOIRE UTILISATEUR ET WORKSPACE]",
        "Utilise ces informations uniquement si elles sont pertinentes pour la demande. Ne les révèle pas comme une liste interne.",
        "Ne mémorise ni n'expose jamais de secrets, tokens, mots de passe ou données sensibles.",
    ]
    for memory in rows:
        scope = "global"
        if memory.workspace_id:
            scope = "workspace"
        if memory.agent_id:
            scope = f"{scope}/agent"
        lines.append(f"- {labels.get(memory.type, memory.type)} ({scope}) : {memory.content}")
    return "\n".join(lines)


def _candidate_memories(user_message: str, assistant_response: str) -> list[tuple[str, str, float]]:
    text = _clean_snippet(user_message)
    candidates: list[tuple[str, str, float]] = []
    lower = text.lower()

    for pattern in INSTRUCTION_PATTERNS:
        if re.search(pattern, lower, re.IGNORECASE):
            candidates.append(("instruction", f"L'utilisateur a donné cette préférence durable : {text}", 0.82))
            break

    if not _is_question(text):
        for pattern in FACT_PATTERNS:
            if re.search(pattern, lower, re.IGNORECASE):
                candidates.append(("fact", f"Information stable sur l'utilisateur ou son organisation : {text}", 0.72))
                break

    for pattern in PROJECT_PATTERNS:
        if re.search(pattern, lower, re.IGNORECASE):
            candidates.append(("project_context", f"Contexte important du workspace : {text}", 0.76))
            break

    response = _clean_snippet(assistant_response)
    if "prochaine étape" in response.lower() or "next step" in response.lower():
        # Keep this conservative: it is useful as workspace context only when
        # the assistant clearly formulated an actionable project follow-up.
        candidates.append(("project_context", f"Suivi potentiel issu de la réponse précédente : {response[:280]}", 0.58))

    return candidates[:4]


def extract_memories_from_turn(
    *,
    conversation_id: str,
    user_message: str,
    assistant_response: str,
) -> int:
    """
    Best-effort automatic memory extraction. Runs outside the request DB
    session so streaming responses are not coupled to the original session.
    """
    db = SessionLocal()
    created = 0
    try:
        conversation = db.get(Conversation, conversation_id)
        if not conversation or not conversation.user_id:
            return 0

        for memory_type, content, confidence in _candidate_memories(user_message, assistant_response):
            if _is_sensitive(content):
                continue
            workspace_scope = conversation.workspace_id if memory_type == "project_context" else None
            agent_scope = conversation.agent_id if memory_type == "instruction" else None
            if _looks_duplicate(db, conversation.user_id, content, workspace_scope, agent_scope):
                continue
            create_memory(
                db,
                user_id=conversation.user_id,
                client_id=conversation.client_id,
                workspace_id=workspace_scope,
                agent_id=agent_scope,
                memory_type=memory_type,
                content=content,
                confidence=confidence,
                source_conversation_id=conversation.id,
            )
            created += 1
        if created:
            log.info(f"[MEMORY] Extracted {created} memories for conversation={conversation_id}")
        return created
    except Exception as exc:
        log.warning(f"[MEMORY] Extraction failed for conversation={conversation_id}: {exc}")
        try:
            db.rollback()
        except Exception:
            pass
        return 0
    finally:
        db.close()
