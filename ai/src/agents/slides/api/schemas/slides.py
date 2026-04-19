# ai/src/agents/slides/api/schemas/slides.py
from typing import List, Literal, Optional
from pydantic import BaseModel, Field


SlideType = Literal["title", "content", "bullets", "two-column", "quote", "closing"]


class SlideIn(BaseModel):
    type: SlideType
    title: str
    subtitle: Optional[str] = None
    bullets: Optional[List[str]] = None
    body: Optional[str] = None
    left: Optional[str] = None          # two-column left content
    right: Optional[str] = None         # two-column right content
    quote: Optional[str] = None
    author: Optional[str] = None
    notes: Optional[str] = None


class SlideDeck(BaseModel):
    title: str
    subtitle: Optional[str] = None
    author: Optional[str] = None
    language: str = "fr"
    slides: List[SlideIn]


class GenerateSlidesRequest(BaseModel):
    prompt: str = Field(..., min_length=3, description="User description of the deck")
    slide_count: int = Field(8, ge=3, le=20, description="Target slide count")
    language: str = Field("fr", description="fr | en | es | de")
    audience: Optional[str] = Field(None, description="e.g. 'investors', 'students'")
    tone: Optional[str] = Field(None, description="e.g. 'professional', 'inspiring'")


class GenerateSlidesResponse(BaseModel):
    deck: SlideDeck
    model: str
