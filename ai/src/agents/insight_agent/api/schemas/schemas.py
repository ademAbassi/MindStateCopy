# ai/src/agents/insight_agent/api/schemas/schemas.py

from typing import List, Literal
from pydantic import BaseModel, field_validator, Extra, Field

# --- Existing Models ---

class InitializeResponse(BaseModel):
    session_id: str

    model_config = {
        "extra": Extra.forbid,     # forbid extra fields
        "from_attributes": True    # replaces orm_mode for v2
    }

class TalkRequest(BaseModel):
    session_id: str
    question: str

    model_config = {
        "extra": Extra.forbid,
        "from_attributes": True
    }

    @field_validator("question")
    @classmethod
    def validate_question(cls, v):
        if not v or len(v.strip()) == 0:
            raise ValueError("The question cannot be empty")
        return v

class TalkResponse(BaseModel):
    answer: str

    model_config = {
        "extra": Extra.forbid,
        "from_attributes": True
    }

    @field_validator("answer")
    @classmethod
    def validate_answer(cls, v):
        if not v or len(v.strip()) == 0:
            raise ValueError("The answer cannot be empty")
        return v

# --- New Models for Charting ---

class DataPoint(BaseModel):
    label: str = Field(
        description="The category, year, or X-axis value for this data point"
    )
    value: float = Field(
        description="The numeric value for the Y-axis"
    )

    model_config = {
        "extra": Extra.forbid,
        "from_attributes": True
    }

class ChartSpec(BaseModel):
    title: str = Field(description="A descriptive title for the chart")
    chart_type: Literal["bar", "line", "scatter", "pie"] = Field(
        description="The best chart type for this data"
    )
    theme: str  # e.g. "Funding", "Revenue", "Market Share"
    x_axis_label: str = Field(description="The name of the X axis")
    y_axis_label: str = Field(description="The name of the Y axis")
    data_points: List[DataPoint] = Field(
        description="The list of data points to plot"
    )

    model_config = {
        "extra": Extra.forbid,
        "from_attributes": True
    }