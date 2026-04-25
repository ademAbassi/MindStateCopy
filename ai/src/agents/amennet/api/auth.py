"""Auth routes — login + OTP verification."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ..core.auth import auth_service, LoginError


router = APIRouter(prefix="/api/amennet/auth", tags=["amennet-auth"])


class LoginRequest(BaseModel):
    user_id: str
    password: str


class OTPRequest(BaseModel):
    challenge_ref: str
    otp_code: str


@router.post("/login")
def login(req: LoginRequest):
    try:
        return auth_service.start_login(req.user_id, req.password)
    except LoginError as e:
        raise HTTPException(401, str(e))


@router.post("/verify-otp")
def verify(req: OTPRequest):
    try:
        return auth_service.verify_otp(req.challenge_ref, req.otp_code)
    except LoginError as e:
        raise HTTPException(401, str(e))
