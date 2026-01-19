from pydantic import BaseModel, EmailStr
from typing import Optional

class ClientCreate(BaseModel):
    first_name: str
    last_name: str
    phone: Optional[str] = None
    email: Optional[EmailStr] = None
    user_id: Optional[str] = None


class ClientResponse(ClientCreate):
    id: str
