# ai/src/agents/insight_agent/api/schemas/schemas.py

from pydantic import BaseModel, field_validator, Extra

class InitializeResponse(BaseModel):
    session_id: str

    model_config = {
        "extra": Extra.forbid,     # interdit les champs supplémentaires
        "from_attributes": True    # remplace orm_mode pour v2
    }

class TalkRequest(BaseModel):
    session_id: str
    question: str

    model_config = {
        "extra": Extra.forbid,
        "from_attributes": True
    }

    # Exemple d’un field_validator compatible v2
    @field_validator("question")
    @classmethod
    def validate_question(cls, v):
        if not v or len(v.strip()) == 0:
            raise ValueError("La question ne peut pas être vide")
        return v

class TalkResponse(BaseModel):
    answer: str

    model_config = {
        "extra": Extra.forbid,
        "from_attributes": True
    }

    # Exemple d’un field_validator pour vérifier que la réponse n’est pas vide
    @field_validator("answer")
    @classmethod
    def validate_answer(cls, v):
        if not v or len(v.strip()) == 0:
            raise ValueError("La réponse ne peut pas être vide")
        return v
