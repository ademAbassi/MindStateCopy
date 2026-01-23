from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
import requests
import base64
import os
from ai.src.debug import debug_request
from ai.src.utils.signed_urls import verify_signed_url

WHITELIST = [
    "/docs",
    "/openapi.json",
    "/health"
]

# Paths that support signed URLs (no Bearer token required if signature is valid)
SIGNED_URL_PATHS = [
    "/ai/insight/generated_report.pdf",
    "/ai/insight/generated_swot.html",
    "/ai/insight/generated_chart.html",
    "/ai/insight/generated_chart.png",
]

KEYCLOAK_URL = os.getenv("KEYCLOAK_URL")
KEYCLOAK_REALM = os.getenv("KEYCLOAK_REALM")
INTROSPECT_ID = os.getenv("KEYCLOAK_CLIENT_ID")
INTROSPECT_SECRET = os.getenv("KEYCLOAK_CLIENT_SECRET")


class KeycloakIntrospectionMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        #print("🔥 Middleware EXECUTING for:", request.url.path)
        #debug_request(request)
        # Allow OPTIONS → required for React

        if request.method == "OPTIONS":
            return await call_next(request)

        path = request.url.path
        if any(path.startswith(w) for w in WHITELIST):
            return await call_next(request)

        # Check for signed URL before requiring Bearer token
        if path in SIGNED_URL_PATHS:
            # Extract signed URL parameters from query string
            conversation_id = request.query_params.get("conversation_id")
            expires = request.query_params.get("expires")
            signature = request.query_params.get("sig")
            
            if conversation_id and expires and signature:
                # Verify the signed URL
                if verify_signed_url(conversation_id, expires, signature):
                    # Valid signed URL - allow access without Bearer token
                    return await call_next(request)
                else:
                    # Invalid or expired signature
                    return JSONResponse(
                        {"detail": "Invalid or expired signed URL"},
                        status_code=403
                    )
            # If no signature params, fall through to Bearer token check

        # Extract token
        auth = request.headers.get("Authorization")
        if not auth or not auth.startswith("Bearer "):
            return JSONResponse({"detail": "Missing Bearer token"}, status_code=401)

        token = auth.split(" ")[1]

        # Proper introspection (RFC7662)
        introspect_url = (
            f"{KEYCLOAK_URL}/realms/{KEYCLOAK_REALM}/protocol/openid-connect/token/introspect"
        )
        #print("🔍 Introspection URL:", introspect_url)
        #print("🔍 Using client:", INTROSPECT_ID)
        #print("🔍 Token (first 20 chars):", token[:20])

        try:
            resp = requests.post(
                introspect_url,
                data={"token": token},
                auth=(INTROSPECT_ID, INTROSPECT_SECRET),  # BASIC AUTH!
                timeout=5
            )
        except Exception as e:
            print(f"Introspection error: {str(e)}")
            return JSONResponse({"detail": f"Introspection error: {str(e)}"}, status_code=401)
        #print("🔍 Introspection status:", resp.status_code)
        #print("🔍 Introspection body:", resp.text)

        if resp.status_code != 200:
            return JSONResponse({"detail": "Introspection failed"}, status_code=401)

        data = resp.json()

        if not data.get("active"):
            return JSONResponse({"detail": "Token inactive"}, status_code=401)

        # Save Keycloak user info
        request.state.user = data

        return await call_next(request)
