# ai/src/agents/finance_agent/api/schemas/file_schema.py
from pydantic import BaseModel, HttpUrl, Field
from typing import Optional
from typing import List, Dict, Any


class FileUploadResponse(BaseModel):
    file_id: str = Field(..., description="Unique identifier of the uploaded file")
    filename: str = Field(..., description="Original name of the uploaded file")
    message: Optional[str] = Field("File uploaded successfully", description="Success message")
    

class ProcessFileRequest(BaseModel):
    file_id: str = Field(..., description="The file that should be processed")
    sheet_name: Optional[str] = "Sheet1"

class ProcessFileResponse(BaseModel):
    file: str
    sheet: str
    total_rows: int
    columns_found: List[str]
    data: List[Dict[str, Any]]
    message: str = "File processed successfully"

