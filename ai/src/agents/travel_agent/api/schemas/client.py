from pydantic import BaseModel, EmailStr
from typing import Optional

class ClientCreate(BaseModel):
    first_name: str
    last_name: str
    phone: Optional[str] = None
    email: Optional[EmailStr] = None
    user_id: Optional[str] = None

# For updating (all fields become optional)
class ClientUpdate(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[EmailStr] = None

class ClientResponse(ClientCreate):
    id: str
