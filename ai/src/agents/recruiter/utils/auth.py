# ai/src/agents/recruiter/utils/auth.py
from fastapi import Request, HTTPException


def get_current_user_id(request: Request) -> str:
    """
    Extract the authenticated user's ID from the Keycloak token claims
    already attached to request.state.user by KeycloakIntrospectionMiddleware.

    Tries 'user_id' first (custom Keycloak attribute), falls back to 'sub'
    (standard OIDC subject claim).

    Raises HTTP 401 if neither claim is present (should never happen in
    production since the middleware already validated the token).
    """
    user: dict = getattr(request.state, "user", {})
    uid = user.get("user_id") or user.get("sub")
    if not uid:
        raise HTTPException(status_code=401, detail="Unauthenticated: user identity not found in token")
    return str(uid)
