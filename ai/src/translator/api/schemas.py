# ai/src/translator/api/schemas.py
from pydantic import BaseModel


class TranslateIn(BaseModel):
    text: str
    target_lang: str
    source_lang: str | None = None
