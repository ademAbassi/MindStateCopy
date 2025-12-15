#ai/src/agents/insight_agent/api/routes/insight_agent.py

import os
import re
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session
from openai import OpenAI

from ai.src.data.db import get_db
from ai.src.agents.insight_agent.db.models import InsightChat

router = APIRouter(prefix="/insight", tags=["Insight Agent"])

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

# --------------------
# Schemas
# --------------------

class InitializeResponse(BaseModel):
    session_id: str


class TalkRequest(BaseModel):
    session_id: str
    question: str


# --------------------
# Utils
# --------------------

def clean_markdown(text: str) -> str:
    text = text.strip()
    text = re.sub(r"\r\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    text = re.sub(r"\n?-{3,}\n?", "\n", text)

    text = re.sub(
        r"(Si vous souhaitez.*$|N’hésitez pas.*$|N'hésite pas.*$)",
        "",
        text,
        flags=re.IGNORECASE | re.DOTALL,
    )

    text = re.sub(r"\n-(\S)", r"\n- \1", text)
    text = re.sub(r"^###\s*", "## ", text, flags=re.MULTILINE)

    return text.strip()


def generate_insight(question: str) -> str:
    prompt = f"""
Tu es un assistant expert en analyse de marché et veille concurrentielle.

RÈGLES STRICTES :
- Réponse concise, informative uniquement
- Aucune phrase de politesse ou de conclusion
- Pas de phrases conditionnelles
- Markdown structuré avec :
  - ## Titres
  - - Listes courtes
- Pas de '---'

Question :
{question}
"""

    response = client.chat.completions.create(
        model="gpt-4.1-mini",
        messages=[{"role": "user", "content": prompt}],
        temperature=0.2,
        max_tokens=1000,
    )

    raw_answer = response.choices[0].message.content
    return clean_markdown(raw_answer)


# --------------------
# Endpoints (ONLY 2)
# --------------------

@router.post("/initialize", response_model=InitializeResponse)
def initialize(db: Session = Depends(get_db)):
    chat = InsightChat(msgs=[])
    db.add(chat)
    db.commit()
    db.refresh(chat)

    return {"session_id": chat.session_id}


@router.post("/talk")
def talk(request: TalkRequest, db: Session = Depends(get_db)):
    chat = (
        db.query(InsightChat)
        .filter(InsightChat.session_id == request.session_id)
        .first()
    )

    if not chat:
        raise HTTPException(status_code=404, detail="Session not found")

    answer = generate_insight(request.question)

    chat.msgs.append(
        {
            "question": request.question,
            "answer": answer,
        }
    )

    db.commit()

    return {"answer": answer}
