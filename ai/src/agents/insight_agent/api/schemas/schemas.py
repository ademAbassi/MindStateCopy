# ai/src/agents/insight_agent/api/schemas/schemas.py
"""Pydantic schemas for the Insight Agent API."""

from pydantic import BaseModel, field_validator, ConfigDict


class InitializeResponse(BaseModel):
    """Response model for session initialization."""
    session_id: str

    model_config = ConfigDict(extra="forbid", from_attributes=True)


class TalkRequest(BaseModel):
    """Request model for chat messages."""
    session_id: str
    question: str

    model_config = ConfigDict(extra="forbid", from_attributes=True)

    @field_validator("question")
    @classmethod
    def validate_question(cls, v):
        if not v or not v.strip():
            raise ValueError("The question cannot be empty")
        return v


class TalkResponse(BaseModel):
    """Response model for chat messages."""
    answer: str

    model_config = ConfigDict(extra="forbid", from_attributes=True)

    @field_validator("answer")
    @classmethod
    def validate_answer(cls, v):
        if not v or not v.strip():
            raise ValueError("The answer cannot be empty")
        return v
