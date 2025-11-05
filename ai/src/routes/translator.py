# ai/src/routes/translator.py
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session
import openai
#from ...main import get_db

router = APIRouter(prefix="/translate", tags=["Translator"])

class TranslateIn(BaseModel):
    text: str
    target_lang: str
    source_lang: str | None = None

@router.post("")
def translate(payload: TranslateIn): # , db: Session = Depends(get_db)):
    sys = f"You are a translator. Translate to {payload.target_lang}."
    if payload.source_lang:
        sys += f" The source language is {payload.source_lang}."
    resp = openai.ChatCompletion.create(
        model="gpt-4o-mini",
        messages=[{"role":"system","content":sys},
                  {"role":"user","content":payload.text}]
    )
    return {"translated": resp.choices[0].message.content.strip()}
