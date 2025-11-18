from pydantic import BaseModel, HttpUrl, Field
from typing import Optional
from typing import List, Dict, Any


#class FileUploadResponse(BaseModel):
#    file_id: str = Field(..., description="Internal file identifier")
#    filename: str = Field(..., description="Original uploaded name")
#    location: Optional[str] = Field(
#        None, description="Optional simple location or bucket name"
#    )

class FileUploadResponse(BaseModel):
    file_id: str = Field(..., description="Unique identifier of the uploaded file")
    filename: str = Field(..., description="Original name of the uploaded file")
    message: Optional[str] = Field("File uploaded successfully", description="Success message")
    

class FileProcessRequest(BaseModel):
    file_id: str = Field(..., description="The file that should be processed")
    sheet_name: Optional[str] = "Sheet1"


