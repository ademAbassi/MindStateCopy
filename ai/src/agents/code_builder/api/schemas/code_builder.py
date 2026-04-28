# ai/src/agents/code_builder/api/schemas/code_builder.py
from typing import List, Literal, Optional
from pydantic import BaseModel, Field


CodeKind = Literal[
    "website",       # Static landing/marketing site (HTML/CSS/JS)
    "react-app",     # Single-file React component or small app
    "python-script", # Python script / CLI / data tool
    "api",           # FastAPI / Express small backend
    "snippet",       # Single function / utility
    "auto",          # Let the model decide based on the prompt
]


class GenerateCodeRequest(BaseModel):
    prompt: str = Field(..., min_length=3, description="What the user wants to build")
    kind: CodeKind = Field("auto", description="Type of project to generate")
    language: str = Field("fr", description="UI language for explanations: fr | en | es | de")


class CodeFile(BaseModel):
    path: str                       # e.g. "index.html", "src/App.tsx", "main.py"
    language: str                   # e.g. "html", "css", "javascript", "tsx", "python"
    content: str                    # The actual code


class GenerateCodeResponse(BaseModel):
    title: str                      # Short project title
    summary: str                    # 1-2 sentence description
    files: List[CodeFile]           # All generated files
    run_instructions: Optional[str] = None  # How to run/preview the code
    preview_html: Optional[str] = None      # Single combined HTML for live preview if applicable
    model: str                      # Which model produced this
