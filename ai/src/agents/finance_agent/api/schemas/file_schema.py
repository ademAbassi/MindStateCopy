from pydantic import BaseModel, HttpUrl, Field
from typing import Optional
from typing import List, Dict, Any

class FileUploadResponse(BaseModel):
    file_url: HttpUrl = Field(..., description="Presigned MinIO URL")
    file_id: str
    bucket: str = "mindstate"

class FileProcessRequest(BaseModel):
    file_url: HttpUrl
    sheet_name: Optional[str] = "Sheet1"

class FileProcessResponse(BaseModel):

    file: str = Field(..., description="Original filename (as stored in MinIO or local)")
    sheet: str = Field(..., description="Name of the Excel sheet that was processed")
    total_rows: int = Field(..., ge=0, description="Total number of data rows (after cleaning)")
    columns_found: List[str] = Field(
        ..., 
        description="List of normalized column names (lowercase, underscores)"
    )
    data: List[Dict[str, Any]] = Field(
        ..., 
        description="Actual transaction rows as list of dictionaries"
    )    